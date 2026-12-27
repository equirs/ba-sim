import { describe, expect, it } from "vitest";
import type { Game } from "../../sim/game";
import type { Runner } from "../../sim/penance/runners/runner";
import type { Player } from "../../sim/player/player";
import { tile, type Tile } from "../../sim/tile";
import { RunnerSpawns } from "./runner-spawns";

const SPAWN = tile(36, 39);

function setup(viewerAt: Tile) {
  const game = {
    ticks: 0,
    schedule: { lastSpawnCheck: null as number | null },
    layout: { runnerSpawn: SPAWN },
    messages: [] as Game["messages"],
    runners: { counts: { cap: 2, total: 3 } },
  };
  const viewer = { position: viewerAt } as Player;
  return { game, spawns: new RunnerSpawns(game as unknown as Game, viewer) };
}

function runner(id: number, spawnedOn: number, state: Partial<Runner> = {}): Runner {
  return { id, spawnedOn, position: tile(40, 30), dying: false, ticksStandingStill: 0, ...state } as Runner;
}

function check(setUp: ReturnType<typeof setup>, tick: number, inView: readonly Runner[] = []): void {
  setUp.game.ticks = tick;
  setUp.game.schedule.lastSpawnCheck = tick;
  setUp.spawns.observe(inView);
}

describe("runner spawns", () => {
  it("expects a spawn at each check out of view of the spawn, until all are out", () => {
    const far = setup(tile(10, 10));
    [10, 20, 30, 40].forEach((tick) => check(far, tick));
    expect(far.spawns.out).toBe(3);
  });

  it("expects no spawn at the cap with every runner that could live in view", () => {
    const watching = setup(tile(10, 10));
    check(watching, 10);
    check(watching, 20);
    check(watching, 30, [runner(1, 10), runner(2, 20)]);
    expect(watching.spawns.out).toBe(2);
  });

  it("counts only the spawns it sees with the spawn in view", () => {
    const near = setup(tile(36, 35));
    check(near, 10, [runner(1, 10)]);
    check(near, 20, [runner(1, 10)]);
    expect(near.spawns.out).toBe(1);
  });

  it("counts a kill on the runner's death and an escape when one vanishes alive", () => {
    const near = setup(tile(40, 35));
    const { game, spawns } = near;
    const dying = runner(1, 10);
    const escaping = runner(2, 20);
    check(near, 10, [dying]);
    check(near, 20, [dying, escaping]);
    Object.assign(dying, { dying: true, ticksStandingStill: 3 });
    game.ticks = 31;
    spawns.observe([dying, escaping]);
    expect(spawns.killed).toBe(1);
    game.ticks = 32;
    spawns.observe([]);
    expect(spawns.toSpawn).toBe(2);
  });

  it("settles the kills on the kill message", () => {
    const { game, spawns } = setup(tile(10, 10));
    game.messages.push({ tick: 5, text: "All of the Penance @mes_hl_blu@Runners</col> have been killed!", to: null });
    spawns.observe([]);
    expect(spawns.killed).toBe(3);
    expect(spawns.toSpawn).toBe(0);
  });
});
