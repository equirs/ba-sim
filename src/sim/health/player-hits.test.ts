import { describe, expect, it } from "vitest";
import { InputQueue } from "../controller";
import type { Game } from "../game";
import { testGame } from "../test-game";
import { chebyshev, tile } from "../tile";
import { DEATH_TICKS } from "./land-hits";

const runTo = (game: Game, tick: number) => {
  while (game.ticks < tick) {
    game.tick();
  }
};

// an attacker alone with the fighters and rangers, so they all target them
function targeted(seed = 1) {
  const { game } = testGame({ seed, spawnCombatNpcs: true, spawnHealers: false, spawnRunners: false });
  const player = game.addPlayer(tile(24, 42), "attacker", new InputQueue());
  game.participants.splice(0, 1);
  return { game, player };
}

describe("hits on players", () => {
  it("land a fighter's hit on the tick it attacks", () => {
    const { game, player } = targeted();
    runTo(game, 10);
    game.combat.ranger.list.length = 0;
    const fighter = () => game.combat.fighter.list[0];
    while (fighter()?.attackedOn == null) {
      game.tick();
    }
    expect(player.health.hits.map(({ tick }) => tick)).toEqual([fighter()!.attackedOn]);
  });

  it("land a ranger's arrow after the bow delay for its distance", () => {
    const { game, player } = targeted();
    runTo(game, 10);
    game.combat.fighter.list.length = 0;
    const ranger = () => game.combat.ranger.list[0];
    while (ranger()?.attackedOn == null) {
      game.tick();
    }
    const distance = chebyshev(ranger()!.position, player.position);
    const landsOn = game.ticks + 1 + Math.floor((3 + distance) / 6);
    expect(player.health.hits).toEqual([]);
    runTo(game, landsOn);
    expect(player.health.hits.at(-1)!.tick).toBe(landsOn);
  });

  it("deal at most the hitpoints the player had as a ranger fired, even if they heal before it lands", () => {
    for (let seed = 1; seed <= 20; seed++) {
      const { game, player } = targeted(seed);
      runTo(game, 10);
      game.combat.fighter.list.length = 0;
      const ranger = () => game.combat.ranger.list[0];
      player.health.hitpoints = 1;
      while (ranger()?.attackedOn == null) {
        game.tick();
      }
      player.health.hitpoints = 50;
      runTo(game, game.ticks + 3);
      expect(player.health.hits[0]!.amount).toBeLessThanOrEqual(1);
    }
  });

  it("break the scroller's open interface on any splat", () => {
    const { game } = testGame({ spawnHealers: false, spawnRunners: false });
    const scroller = game.addPlayer(tile(30, 30), "attacker", new InputQueue(), { scroller: true });
    game.schedule.clickPrayer(false, game.ticks);
    scroller.health.queue({ amount: 0, landsOn: 5, style: "damage" });
    runTo(game, 4);
    expect(game.schedule.interfaces.open).not.toBeNull();
    game.tick();
    expect(game.schedule.interfaces.open).toBeNull();
  });

  it("clear every interface as a ranged attack is fired, but only one queued behind the open one on other hits", () => {
    const upAfter = (ranged: { rangedFiredOn?: number }) => {
      const { game } = testGame({ spawnHealers: false, spawnRunners: false });
      const scroller = game.addPlayer(tile(30, 30), "attacker", new InputQueue(), { scroller: true });
      game.schedule.readForcingItem("scrawled-note");
      game.schedule.readForcingItem("stone-tablet");
      scroller.health.queue({ amount: 0, landsOn: 2, style: "damage", ...ranged });
      runTo(game, "rangedFiredOn" in ranged ? 1 : 2);
      return game.schedule.interfaces.up;
    };
    expect(upAfter({})).toBe(1);
    expect(upAfter({ rangedFiredOn: 1 })).toBe(0);
  });

  it("fail the wave once a player's hitpoints run out, and the dead player no longer acts", () => {
    const { game, input } = testGame({ spawnHealers: false, spawnRunners: false });
    const { defender } = game;
    defender.health.hitpoints = 2;
    defender.health.queue({ amount: 2, landsOn: 3, style: "damage" });
    runTo(game, 3);
    expect(game.failedOn).toBe(3);
    expect(game.messages.at(-1)).toMatchObject({ text: "Oh dear, you are dead!", to: defender });
    const at = defender.position;
    input.push({ type: "walk", target: tile(at.x, at.y + 3) });
    runTo(game, 3 + DEATH_TICKS + 20);
    expect(defender.position).toEqual(at);
    expect(game.waveEndTick).toBeNull();
  });
});
