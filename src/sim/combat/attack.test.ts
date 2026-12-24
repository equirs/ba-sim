import { describe, expect, it } from "vitest";
import type { Command } from "../commands/commands";
import { InputQueue } from "../controller";
import type { Arrow } from "../items/items";
import { testGame } from "../test-game";
import { tile, type Tile } from "../tile";
import { bowDelay } from "./attack";
import type { GameOptions } from "../game-options";
import { FIRST_CALL_CHANGE } from "../wave/schedule";
import { maxClawSpecDamage } from "./claw-spec";

const ATTACK: Command = { type: "interact", target: { kind: "attack", npc: "fighter", id: 1 } };

// an attacker beside the fighter's spawn, with bullet arrows worn and controlled called
function armed(at: Tile = tile(24, 44), arrows: Arrow = "bullet-arrow", options: Partial<GameOptions> = {}) {
  const { game } = testGame({
    spawnCombatNpcs: true,
    spawnHealers: false,
    spawnRunners: false,
    forcedCalls: { attacker: ["controlled"] },
    ...options,
  });
  const input = new InputQueue();
  const player = game.addPlayer(at, "attacker", input);
  player.equipment.wear(arrows, 300);
  while (game.ticks < 10) {
    game.tick();
  }
  const fighter = game.combat.fighter.list[0]!;
  return { game, input, player, fighter };
}

describe("attacks", () => {
  it("land a bow's hit a tick after its delay, adding 5 to every hit of the called style", () => {
    const { game, input, player, fighter } = armed();
    input.push(ATTACK);
    game.tick();
    const shotOn = game.ticks;
    expect(player.equipment.ammoCount).toBe(299);
    const landsOn = shotOn + bowDelay(3) + 1;
    while (game.ticks < landsOn - 1) {
      game.tick();
    }
    expect(fighter.hits).toEqual([]);
    game.tick();
    expect(fighter.hits).toHaveLength(1);
    expect(fighter.hits[0]!.amount).toBeGreaterThanOrEqual(5);
  });

  it("deal nothing with the wrong arrows, count the wrong hit, and recoil 2 on the attacker a tick later", () => {
    const { game, input, player, fighter } = armed(tile(24, 44), "field-arrow");
    input.push(ATTACK);
    game.tick();
    const shotOn = game.ticks;
    for (let i = 0; i < 3; i++) {
      game.tick();
    }
    expect(fighter.hits.map((hit) => hit.amount)).toEqual([0]);
    expect(game.attacks.wrongHits).toBe(1);
    expect(player.health.hits).toContainEqual(expect.objectContaining({ amount: 2, tick: shotOn + 1 }));
  });

  it("use the weapon a switch clicked just before puts on", () => {
    const { game, input, player } = armed();
    const darkBow = player.inventory.slots.indexOf("dark-bow");
    input.push({ type: "wield", slot: darkBow });
    input.push(ATTACK);
    game.tick();
    expect(player.equipment.ammoCount).toBe(298);
    expect(player.inventory.slots[darkBow]).toBe("3rd-age-bow");
  });

  it("drop the target for a switch clicked just after, walking toward it instead", () => {
    const { game, input, player } = armed(tile(24, 42));
    const darkBow = player.inventory.slots.indexOf("dark-bow");
    input.push(ATTACK);
    input.push({ type: "wield", slot: darkBow });
    game.tick();
    expect(player.equipment.weapon).toBe("dark-bow");
    expect(player.appearance.animation).toBeNull();
    expect(player.interaction).toBeNull();
    expect(player.position).toEqual(tile(24, 44));
  });

  it("fire two arrows from the dark bow", () => {
    const { game, input, player } = armed();
    player.equipment.wear("dark-bow");
    input.push(ATTACK);
    game.tick();
    expect(player.equipment.ammoCount).toBe(298);
  });

  it("spec with the claws for two hits, then two the tick after", () => {
    const { game, input, player, fighter } = armed(tile(24, 46));
    player.equipment.wear("dragon-claws");
    player.attackStyle = 2;
    input.push({ type: "toggle-spec" });
    input.push(ATTACK);
    game.tick();
    expect(player.spec.energy).toBe(50);
    game.tick();
    expect(fighter.hits.map((hit) => hit.tick)).toEqual([game.ticks, game.ticks]);
    game.tick();
    // a hit can kill it before the last two land
    expect(fighter.hits.slice(2).every((hit) => hit.tick === game.ticks)).toBe(true);
  });

  it("tag with the blowpipe without arrows, as a wrong hit that lands a tick after the thrown delay", () => {
    const { game, input, player, fighter } = armed();
    player.equipment.takeOff("ammo");
    player.equipment.wear("toxic-blowpipe");
    // rapid, since the blowpipe starts on longrange
    player.attackStyle = 1;
    input.push(ATTACK);
    game.tick();
    expect(player.attackReadyOn).toBe(game.ticks + 2);
    game.tick();
    expect(fighter.hits).toEqual([]);
    game.tick();
    expect(fighter.hits.map((hit) => hit.amount)).toEqual([0]);
    expect(game.attacks.wrongHits).toBe(1);
  });

  it("turn an idle npc on the hitter as the hit lands, and leave one with a target on it", () => {
    // wrong arrows, so the hits deal nothing and the fighter lives
    const { game, input, player, fighter } = armed(tile(24, 44), "field-arrow");
    const other = game.participants[0]!.player;
    input.push(ATTACK);
    while (fighter.hits.length === 0) {
      expect(fighter.target).toBeNull();
      game.tick();
    }
    expect(fighter.target).toBe(player);
    fighter.target = other;
    const hits = fighter.hits.length;
    while (fighter.hits.length === hits) {
      game.tick();
    }
    expect(fighter.target).toBe(other);
  });

  it("light the spec bar short of energy, then shoot normally for none with a message", () => {
    const { game, input, player } = armed();
    player.equipment.wear("dark-bow");
    player.spec.energy = 45;
    input.push({ type: "toggle-spec" });
    game.tick();
    expect(player.spec.armed).toBe(true);
    input.push(ATTACK);
    game.tick();
    expect(game.messages.at(-1)!.text).toBe("You don't have enough power left.");
    expect(player.spec).toMatchObject({ energy: 45, armed: false });
    expect(player.equipment.ammoCount).toBe(298);
  });

  it("land every hit for its max, plus the level bonus, with Always max hit", () => {
    const { game, input, fighter } = armed(tile(24, 44), "bullet-arrow", { alwaysMaxHit: true });
    input.push(ATTACK);
    while (fighter.hits.length === 0) {
      game.tick();
    }
    expect(fighter.hits.map((hit) => hit.amount)).toEqual([Math.min(36 + 5, fighter.maxHitpoints)]);
  });

  it.each([1, 3])("add the attacker's level %i to a hit that matches the call", (attackerLevel) => {
    const { game, input, fighter } = armed(tile(24, 44), "bullet-arrow", { alwaysMaxHit: true, attackerLevel });
    fighter.hitpoints = 1000;
    input.push(ATTACK);
    while (fighter.hits.length === 0) {
      game.tick();
    }
    expect(fighter.hits[0]!.amount).toBe(39 + attackerLevel);
  });

  it("split a max claw spec from the top of the first swing's range", () => {
    expect(maxClawSpecDamage(30)).toEqual([29, 14, 7, 8]);
  });

  it("spec the dark bow for 55% with two arrows of at least 5 each", () => {
    const { game, input, player, fighter } = armed();
    player.equipment.wear("dark-bow");
    fighter.hitpoints = 1000;
    input.push({ type: "toggle-spec" });
    input.push(ATTACK);
    game.tick();
    expect(player.spec.energy).toBe(45);
    expect(player.equipment.ammoCount).toBe(298);
    while (fighter.hits.length < 2) {
      game.tick();
    }
    expect(fighter.hits.map((hit) => hit.amount >= 5 + 5)).toEqual([true, true]);
  });

  it("refuse the scorching bow's spec on penance, shooting normally for no energy", () => {
    const { game, input, player } = armed();
    player.equipment.wear("scorching-bow");
    input.push({ type: "toggle-spec" });
    input.push(ATTACK);
    game.tick();
    expect(player.appearance.animation?.tick).toBe(game.ticks);
    expect(game.messages.at(-1)!.text).toBe("Scorching shackles won't work against a non-demon enemy.");
    expect(player.spec).toMatchObject({ energy: 100, armed: false });
    expect(player.equipment.ammoCount).toBe(299);
  });

  it("land the venator's hit a tick after the attack from any distance", () => {
    const { game, input, player, fighter } = armed(tile(24, 42));
    player.equipment.wear("venator-bow");
    input.push(ATTACK);
    game.tick();
    expect(player.appearance.animation?.tick).toBe(game.ticks);
    game.tick();
    expect(fighter.hits).toEqual([]);
    game.tick();
    expect(fighter.hits).toHaveLength(1);
  });

  it("shoot a bow on the tick a run brings the player into range", () => {
    const { game, input, player, fighter } = armed(tile(24, 35));
    input.push(ATTACK);
    while (player.appearance.animation === null) {
      game.tick();
    }
    expect(player.appearance.animation.tick).toBe(game.ticks);
    expect(player.stepsThisTick).toHaveLength(2);
    // both steps of the run, so the 3rd age bow fires from 8 tiles rather than its range of 9
    expect(Math.abs(player.position.y - fighter.position.y)).toBe(8);
  });

  it("swing the claws on the tick the player steps beside the fighter", () => {
    const { game, input, player } = armed(tile(24, 44));
    player.equipment.wear("dragon-claws");
    input.push(ATTACK);
    game.tick();
    expect(player.position).toEqual(tile(24, 46));
    expect(player.appearance.animation?.tick).toBe(game.ticks);
  });

  it("show a 0 for a hit after the killing one on its tick, and lose the hits after it", () => {
    const { game, input, player, fighter } = armed(tile(24, 46), "bullet-arrow", { alwaysMaxHit: true });
    player.equipment.wear("dragon-claws");
    player.attackStyle = 2;
    fighter.hitpoints = 1;
    input.push({ type: "toggle-spec" });
    input.push(ATTACK);
    for (let i = 0; i < 3; i++) {
      game.tick();
    }
    expect(fighter.hits.map((hit) => hit.amount)).toEqual([1, 0]);
  });

  it("deal more damage potted than unpotted", () => {
    // wave 10's fighters have the most hitpoints, so few first shots kill
    const firstShots = (attackersPotted: boolean) =>
      Array.from({ length: 60 }, (_, i) => {
        const { game, input, fighter } = armed(tile(24, 44), "bullet-arrow", {
          wave: 10,
          seed: i + 1,
          attackersPotted,
        });
        input.push(ATTACK);
        while (fighter.hits.length === 0) {
          game.tick();
        }
        return fighter.hits[0]!.amount;
      }).reduce((sum, damage) => sum + damage, 0);
    expect(firstShots(true)).toBeGreaterThan(firstShots(false) * 1.05);
  });
});

describe("the call an attack answers", () => {
  // a player 3 tiles from the spawned fighter, attacking on the call change tick with arrows for the first call
  function attackOnCallChange(scroller: boolean, options: Partial<GameOptions> = {}) {
    const { game } = testGame({
      spawnCombatNpcs: true,
      spawnHealers: false,
      spawnRunners: false,
      forcedCalls: { attacker: ["controlled", "accurate"] },
      ...options,
    });
    while (game.combat.fighter.list.length === 0) {
      game.tick();
    }
    const fighter = game.combat.fighter.list[0]!;
    const input = new InputQueue();
    const player = game.addPlayer(tile(fighter.position.x, fighter.position.y - 3), "attacker", input, { scroller });
    if (!scroller) {
      // beside the attacker, so the fighter stays in range if it goes for the scroller
      game.addPlayer(tile(fighter.position.x + 1, fighter.position.y - 3), "collector", new InputQueue(), {
        scroller: true,
      });
    }
    player.equipment.wear("bullet-arrow", 300);
    while (game.ticks < FIRST_CALL_CHANGE - 1) {
      game.tick();
    }
    input.push({ type: "interact", target: { kind: "attack", npc: "fighter", id: fighter.id } });
    game.tick();
    expect(player.appearance.animation?.tick).toBe(FIRST_CALL_CHANGE);
    while (fighter.hits.length === 0) {
      game.tick();
    }
    return fighter.hits[0]!.amount;
  }

  it("is the new one for the scroller on the call change tick", () => {
    expect(attackOnCallChange(true)).toBe(0);
  });

  it("is the old one for a player whose turn comes before the scroller's", () => {
    expect(attackOnCallChange(false, { pidOrder: "scroller-last" })).toBeGreaterThanOrEqual(5);
  });

  it("is the new one for a player whose turn comes after the scroller's", () => {
    expect(attackOnCallChange(false, { pidOrder: "scroller-first" })).toBe(0);
  });
});
