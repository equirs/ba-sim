import { describe, expect, it } from "vitest";
import type { Game } from "../../sim/game";
import type { Player } from "../../sim/player/player";
import { tile } from "../../sim/tile";
import { HealerSpawns } from "./healer-spawns";

const COUNTS = { cap: 2, total: 3, hitpoints: 30 };
const PLAN = { reserves: [18], end: 30 };
const viewer = { position: tile(10, 40) } as Player;
const healer = { position: tile(45, 40) } as Player;

function stubGame() {
  return {
    ticks: 0,
    schedule: { lastSpawnCheck: null as number | null },
    layout: { healerSpawn: tile(42, 38) },
    messages: [] as Game["messages"],
    participants: [
      { player: viewer, role: "attacker" },
      { player: healer, role: "healer" },
    ],
  };
}

// plays the checks at 6.0, 12.0 and 18.0 out of view of the spawn, with the healers seen alive at 18.0
function played(spawns: HealerSpawns, aliveAtEighteen: number) {
  const game = stubGame();
  for (const tick of [10, 20, 30]) {
    game.ticks = tick;
    game.schedule.lastSpawnCheck = tick;
    const alive = tick === 30 ? aliveAtEighteen : 0;
    spawns.observe(game as unknown as Game, viewer, { sawSpawn: false, dead: 0, alive });
  }
  return game;
}

function at(game: ReturnType<typeof stubGame>, tick: number): Game {
  game.ticks = tick;
  return game as unknown as Game;
}

describe("healer spawns", () => {
  it("counts the plan's reserve, and the death it needs", () => {
    const spawns = new HealerSpawns(COUNTS, PLAN);
    played(spawns, 1);
    expect(spawns.out).toBe(3);
    expect(spawns.killed).toBe(1);
  });

  it("doesn't count the reserve with every healer that could live in view", () => {
    const spawns = new HealerSpawns(COUNTS, PLAN);
    played(spawns, 2);
    expect(spawns.toSpawn).toBe(1);
  });

  it("expects no more healers than the plan's reserves, until a call swaps the plan", () => {
    const counts = { ...COUNTS, total: 4 };
    const swaps = [{ chat: ["bad"], plan: { reserves: [18, 30], end: 36 } }];
    const spawns = new HealerSpawns(counts, { ...PLAN, swaps });
    const game = played(spawns, 1);
    expect(spawns.toSpawn).toBe(0);
    game.messages.push({ tick: 31, text: "Bad", to: null, from: healer, channel: "friends" });
    spawns.observe(at(game, 31), viewer, { sawSpawn: false, dead: 0, alive: 1 });
    expect(spawns.toSpawn).toBe(1);
  });

  it("takes the reserve back on a teammate's no-spawn call", () => {
    const spawns = new HealerSpawns(COUNTS, PLAN);
    const game = played(spawns, 1);
    game.messages.push({ tick: 31, text: "no 18", to: null, from: healer, channel: "friends" });
    spawns.observe(at(game, 31), viewer, { sawSpawn: false, dead: 0, alive: 0 });
    expect(spawns.out).toBe(2);
  });

  it("moves the reserve to the late spawn the healer player calls", () => {
    const spawns = new HealerSpawns(COUNTS, PLAN);
    const game = played(spawns, 1);
    const sight = { sawSpawn: false, dead: 0, alive: 0 };
    game.messages.push({ tick: 31, text: "30sp", to: null, from: healer, channel: "friends" });
    spawns.observe(at(game, 31), viewer, sight);
    expect(spawns.out).toBe(2);
    for (const [check, out] of [
      [40, 2],
      [50, 3],
    ] as const) {
      game.schedule.lastSpawnCheck = check;
      spawns.observe(at(game, check), viewer, sight);
      expect(spawns.out).toBe(out);
    }
  });

  it("keeps a reserve the player saw through a teammate's no-spawn call", () => {
    const spawns = new HealerSpawns(COUNTS, PLAN);
    const game = played(spawns, 1);
    game.messages.push({ tick: 31, text: "no 18", to: null, from: healer, channel: "friends" });
    spawns.observe(at(game, 31), viewer, { sawSpawn: false, dead: 0, alive: 0, seen: new Set([3]) });
    expect(spawns.out).toBe(3);
  });

  it("takes back a spawn counted on the check a teammate calls missed", () => {
    const spawns = new HealerSpawns(COUNTS, { reserves: [12, 18], end: 30 });
    const game = stubGame();
    // the 2nd healer misses 12.0, so the reserve counted at 18.0 is within the plan
    const check = (tick: number, sawSpawn: boolean, at: Player) => {
      game.ticks = tick;
      game.schedule.lastSpawnCheck = tick;
      spawns.observe(game as unknown as Game, at, { sawSpawn, dead: 1, alive: 0 });
    };
    check(10, true, healer);
    check(20, false, healer);
    check(30, false, viewer);
    expect(spawns.out).toBe(2);
    game.messages.push({ tick: 31, text: "no 18", to: null, from: healer, channel: "friends" });
    spawns.observe(at(game, 31), viewer, { sawSpawn: false, dead: 1, alive: 0 });
    expect(spawns.out).toBe(1);
  });

  it("keeps the healer player's own count through a teammate's no-spawn call", () => {
    const spawns = new HealerSpawns(COUNTS, PLAN, true);
    const game = played(spawns, 1);
    const out = spawns.out;
    game.messages.push({ tick: 31, text: "no 18", to: null, from: healer, channel: "friends" });
    spawns.observe(at(game, 31), viewer, { sawSpawn: false, dead: 0, alive: 1 });
    expect(out).toBe(3);
    expect(spawns.out).toBe(out);
  });

  it("lists the reserves whose checks passed without a spawn in view", () => {
    const missedOf = (at: Player, sawReserve: boolean) => {
      const spawns = new HealerSpawns(COUNTS, PLAN);
      const game = stubGame();
      for (const tick of [10, 20, 30, 40]) {
        game.ticks = tick;
        game.schedule.lastSpawnCheck = tick;
        const sawSpawn = tick < 30 || (tick === 30 && sawReserve);
        spawns.observe(game as unknown as Game, at, { sawSpawn, dead: 0, alive: 2 });
      }
      return spawns.missedReserves;
    };
    expect(missedOf(healer, false)).toEqual([18]);
    expect(missedOf(healer, true)).toEqual([]);
    expect(missedOf(viewer, false)).toEqual([]);
  });

  it("lists no missed reserve that may have spawned early out of view", () => {
    const spawns = new HealerSpawns(COUNTS, { reserves: [24], end: 30 });
    const game = stubGame();
    for (const tick of [10, 20, 30, 40]) {
      game.ticks = tick;
      game.schedule.lastSpawnCheck = tick;
      const sight = { sawSpawn: tick < 30, dead: 0, alive: 2 };
      spawns.observe(game as unknown as Game, tick === 30 ? viewer : healer, sight);
    }
    expect(spawns.missedReserves).toEqual([]);
  });

  it("counts a spawn a teammate calls for a check that ran", () => {
    const spawns = new HealerSpawns(COUNTS, null);
    const game = stubGame();
    // the cap is out by 12.0, so the player expects none at 18.0
    for (const tick of [10, 20, 30]) {
      game.ticks = tick;
      game.schedule.lastSpawnCheck = tick;
      spawns.observe(game as unknown as Game, viewer, { sawSpawn: false, dead: 0, alive: 2 });
    }
    expect(spawns.out).toBe(2);
    game.messages.push({ tick: 31, text: "18sp", to: null, from: healer, channel: "friends" });
    spawns.observe(at(game, 31), viewer, { sawSpawn: false, dead: 0, alive: 2 });
    expect(spawns.out).toBe(3);
  });

  it("takes healers out of view as dead from the end the healer last called", () => {
    const spawns = new HealerSpawns(COUNTS, PLAN);
    const game = played(spawns, 1);
    spawns.observe(at(game, 50), viewer, { sawSpawn: false, dead: 0, alive: 0 });
    expect(spawns.killed).toBe(3);
    const late = new HealerSpawns(COUNTS, PLAN);
    const lateGame = played(late, 1);
    lateGame.messages.push({ tick: 40, text: "36", to: null, from: healer, channel: "friends" });
    late.observe(at(lateGame, 50), viewer, { sawSpawn: false, dead: 0, alive: 0 });
    expect(late.killed).toBe(1);
  });

  it("counts a spawn after a death the healer player knows of from the poison alone", () => {
    const watched = new HealerSpawns(COUNTS, null, true);
    const unwatched = new HealerSpawns(COUNTS, null);
    played(watched, 1);
    played(unwatched, 1);
    expect(watched.out).toBe(3);
    expect(unwatched.out).toBe(2);
  });

  it("leaves the end out for the healer player", () => {
    const spawns = new HealerSpawns(COUNTS, PLAN, true);
    const game = played(spawns, 1);
    spawns.observe(at(game, 50), viewer, { sawSpawn: false, dead: 0, alive: 0 });
    expect(spawns.killed).toBe(1);
  });
});
