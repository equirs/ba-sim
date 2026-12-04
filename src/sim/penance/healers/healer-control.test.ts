import { describe, expect, it } from "vitest";
import { InputQueue } from "../../controller";
import { testGame } from "../../test-game";
import { chebyshev, tile } from "../../tile";
import { HEALER_SCENARIOS, healerRule, type HealerControl } from "./healer-control";

// a healer past its first spray with nothing to target, which roams
function roaming(healerControl: HealerControl, seed = 1) {
  const { game } = testGame({ healerControl, seed });
  game.defender.position = tile(16, 16);
  while (game.healers.list.length === 0) {
    game.tick();
  }
  const healer = game.healers.list[0]!;
  healer.lastSprayed = "runner";
  healer.nextSearchOn = Infinity;
  return { game, healer };
}

describe("healer control", () => {
  it("picks the healer's own rule over the rule for all", () => {
    const control = { all: { roam: "stay" }, byId: { 2: { roam: "narnia" } } } as const;
    expect(healerRule(control, 1).roam).toBe("stay");
    expect(healerRule(control, 2).roam).toBe("narnia");
    expect(healerRule(undefined, 1)).toEqual({});
  });

  it("adds a healer's own lures on top of the roam for all", () => {
    const control: HealerControl = { all: { roam: "narnia" }, byId: { 1: { lures: ["collector"] } } };
    expect(healerRule(control, 1)).toEqual({ roam: "narnia", lures: ["collector"] });
    expect(healerRule(control, 2)).toEqual({ roam: "narnia" });
  });

  it("keeps a healer in place when it stays", () => {
    const { game, healer } = roaming(HEALER_SCENARIOS.best);
    const start = healer.position;
    for (let i = 0; i < 40; i++) {
      game.tick();
    }
    expect(healer.position).toEqual(start);
  });

  it("sends a healer to a floor tile far from the healer player in a narnia", () => {
    const { game, healer } = roaming(HEALER_SCENARIOS.worst);
    const healerPlayer = game.addPlayer(tile(43, 33), "healer", new InputQueue());
    const start = chebyshev(healer.position, healerPlayer.position);
    for (let i = 0; i < 40; i++) {
      game.tick();
    }
    expect(game.map.isWalkable(healer.destination)).toBe(true);
    expect(chebyshev(healer.destination, healerPlayer.position)).toBeGreaterThan(20);
    expect(chebyshev(healer.position, healerPlayer.position)).toBeGreaterThan(start);
  });

  it("rolls destinations without a rule", () => {
    const { game, healer } = roaming({}, 3);
    const start = healer.destination;
    for (let i = 0; i < 80; i++) {
      game.tick();
    }
    expect(healer.destination).not.toEqual(start);
  });

  it("targets the preferred role among the players it sees, on every seed", () => {
    for (let seed = 1; seed <= 12; seed++) {
      const { game } = testGame({ seed, healerControl: { all: { prefer: ["collector"] } } });
      const spawn = game.layout.healerSpawn;
      game.defender.position = tile(spawn.x + 1, spawn.y - 3);
      const collector = game.addPlayer(tile(spawn.x - 1, spawn.y - 3), "collector", new InputQueue());
      while (game.healers.list.length === 0) {
        game.tick();
      }
      game.tick();
      const { target } = game.healers.list[0]!;
      expect(target?.kind === "player" && target.player).toBe(collector);
    }
  });

  it("lures a healer onto the seat named for its first target, on every seed", () => {
    for (let seed = 1; seed <= 12; seed++) {
      const { game } = testGame({ seed, healerControl: { byId: { 1: { lures: ["defender"] } } } });
      const spawn = game.layout.healerSpawn;
      game.defender.position = tile(spawn.x + 1, spawn.y - 3);
      game.addPlayer(tile(spawn.x - 1, spawn.y - 3), "collector", new InputQueue(), { seat: "collector" });
      while (game.healers.list.length === 0) {
        game.tick();
      }
      game.tick();
      const { target } = game.healers.list[0]!;
      expect(target?.kind === "player" && target.player).toBe(game.defender);
    }
  });

  it("lures a healer onto the 2nd attacker or, in a duo heal, the 2nd healer", () => {
    for (const seat of ["2nd attacker", "2nd healer"] as const) {
      const { game } = testGame({ healerControl: { byId: { 1: { lures: ["second"] } } } });
      const spawn = game.layout.healerSpawn;
      game.defender.position = tile(spawn.x + 1, spawn.y - 3);
      const role = seat === "2nd healer" ? "healer" : "attacker";
      const second = game.addPlayer(tile(spawn.x - 1, spawn.y - 3), role, new InputQueue(), { seat });
      while (game.healers.list.length === 0) {
        game.tick();
      }
      game.tick();
      const { target } = game.healers.list[0]!;
      expect(target?.kind === "player" && target.player).toBe(second);
    }
  });

  it("lures a healer onto the runner named for its second target, on every seed", () => {
    for (let seed = 1; seed <= 12; seed++) {
      const { game } = testGame({ wave: 3, seed, healerControl: { byId: { 1: { lures: [null, 2] } } } });
      while (game.runners.list.length < 2 || game.healers.list.length === 0) {
        game.tick();
      }
      // both runners in the healer's search range
      const spawn = game.layout.runnerSpawn;
      game.runners.list.forEach((runner, i) => (runner.position = tile(spawn.x + i, spawn.y)));
      const healer = game.healers.list[0]!;
      Object.assign(healer, { target: null, lastSprayed: "player", nextSearchOn: 0, targetsTaken: 1 });
      healer.position = tile(spawn.x, spawn.y - 4);
      game.tick();
      expect(healer.target?.kind === "runner" && healer.target.runner.id).toBe(2);
    }
  });

  it("falls back on a roll when no preferred role is in sight", () => {
    const { game } = testGame({ healerControl: { all: { prefer: ["attacker"] } } });
    const spawn = game.layout.healerSpawn;
    game.defender.position = tile(spawn.x + 1, spawn.y - 3);
    while (game.healers.list.length === 0) {
      game.tick();
    }
    game.tick();
    const { target } = game.healers.list[0]!;
    expect(target?.kind === "player" && target.player).toBe(game.defender);
  });

  it("leaves poison calls alone, so a forced choice can't change them", () => {
    const callsWith = (healerControl: HealerControl) => {
      const { game } = testGame({ healerControl, seed: 7 });
      const calls = [];
      for (let i = 0; i < 160; i++) {
        game.tick();
        calls.push(game.poisonCall);
      }
      return calls;
    };
    expect(callsWith(HEALER_SCENARIOS.worst)).toEqual(callsWith(HEALER_SCENARIOS.random));
  });
});
