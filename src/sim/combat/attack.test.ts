import { describe, expect, it } from "vitest";
import type { Command } from "../commands";
import { InputQueue } from "../controller";
import type { Arrow } from "../items";
import { testGame } from "../test-game";
import { tile, type Tile } from "../tile";
import { bowDelay } from "./attack";
import type { GameOptions } from "../game";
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

  it("deal nothing with the wrong arrows, and count the wrong hit", () => {
    const { game, input, fighter } = armed(tile(24, 44), "field-arrow");
    input.push(ATTACK);
    for (let i = 0; i < 4; i++) {
      game.tick();
    }
    expect(fighter.hits.map((hit) => hit.amount)).toEqual([0]);
    expect(game.attacks.wrongHits).toBe(1);
  });

  it("use the weapon a switch clicked on the same tick puts on", () => {
    const { game, input, player } = armed();
    const darkBow = player.inventory.slots.indexOf("dark-bow");
    input.push(ATTACK);
    input.push({ type: "wield", slot: darkBow });
    game.tick();
    expect(player.equipment.ammoCount).toBe(298);
    expect(player.inventory.slots[darkBow]).toBe("3rd-age-bow");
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

  it("turn an npc on the hitter as the hit lands, unless it is swinging at its target", () => {
    // wrong arrows, so the hits deal nothing and the fighter lives
    const { game, input, player, fighter } = armed(tile(24, 44), "field-arrow");
    const other = game.participants[0]!.player;
    input.push(ATTACK);
    while (fighter.hits.length === 0) {
      expect(fighter.target).toBeNull();
      game.tick();
    }
    expect(fighter.target).toBe(player);
    // walking to a new target, it still turns
    fighter.aimAt(other, game.ticks);
    const hits = fighter.hits.length;
    while (fighter.hits.length === hits) {
      game.tick();
    }
    expect(fighter.target).toBe(player);
    // once it swings at a target, it keeps it
    fighter.aimAt(other, game.ticks);
    fighter.attackedOn = game.ticks;
    const swung = fighter.hits.length;
    while (fighter.hits.length === swung) {
      game.tick();
    }
    expect(fighter.target).toBe(other);
  });

  it("keep the spec bar dark without the energy for it", () => {
    const { game, input, player } = armed();
    player.equipment.wear("magic-shortbow-i");
    player.spec.energy = 40;
    input.push({ type: "toggle-spec" });
    game.tick();
    expect(player.spec.armed).toBe(false);
    expect(game.messages.at(-1)!.text).toBe("You do not have enough special attack energy left.");
  });

  it("land every hit for its max, plus the level bonus, with Always max hit", () => {
    const { game, input, fighter } = armed(tile(24, 44), "bullet-arrow", { alwaysMaxHit: true });
    input.push(ATTACK);
    while (fighter.hits.length === 0) {
      game.tick();
    }
    expect(fighter.hits.map((hit) => hit.amount)).toEqual([Math.min(36 + 5, fighter.maxHitpoints)]);
  });

  it("split a max claw spec from the top of the first swing's range", () => {
    expect(maxClawSpecDamage(30)).toEqual([29, 14, 7, 8]);
  });
});
