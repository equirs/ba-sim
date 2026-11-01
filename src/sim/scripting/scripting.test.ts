import { describe, expect, it } from "vitest";
import type { DefenderScript } from "./script";
import waveOneCaveBlock from "../../strategies/w1-cave-block";
import { scriptOf } from "./script-info";
import { permutations, play, sweep } from "./sweep";
import { tile, type Tile } from "../tile";

describe("permutations", () => {
  it("lists every combination of free movements per runner", () => {
    expect(permutations(2, 1)).toEqual([
      ["s", "s"],
      ["s", "e"],
      ["s", "w"],
      ["e", "s"],
      ["e", "e"],
      ["e", "w"],
      ["w", "s"],
      ["w", "e"],
      ["w", "w"],
    ]);
    expect(permutations(1, 2)).toHaveLength(9);
  });
});

describe("sweep", () => {
  it("matches playing every permutation, though it plays each distinct wave once", () => {
    const options = { wave: 1, script: scriptOf(waveOneCaveBlock), depth: 2 };
    const results = sweep(options);
    expect(results).toEqual(results.map(({ movements }) => play(options, movements)));
    expect(new Set(results.map(({ usedMovements }) => usedMovements.join())).size).toBeLessThan(results.length);
  });
});

describe("scripts", () => {
  it("send commands that apply on the next tick, like clicks", () => {
    const ticksSeen: number[] = [];
    const script: DefenderScript = function* (d) {
      ticksSeen.push(d.tick);
      yield* d.walkTo(tile(33, 20));
      ticksSeen.push(d.tick);
    };
    play({ wave: 1, script, depth: 0, maxTicks: 5 }, []);
    // the walk is sent after tick 0 and takes two running ticks
    expect(ticksSeen).toEqual([0, 2]);
  });

  it("see a runner's first free movement even long after it happened", () => {
    let seen: string | null = null;
    const script: DefenderScript = function* (d) {
      yield* d.wait(40);
      seen = yield* d.firstMovementOf(1);
    };
    play({ wave: 1, script, depth: 1, maxTicks: 45 }, ["e", "s"]);
    expect(seen).toBe("east");
  });

  it("can't change the game through what they read", () => {
    let position: Tile | undefined;
    const script: DefenderScript = function* (d) {
      yield* d.waitUntil(() => d.game.runner(1) !== undefined);
      position = d.game.runner(1)!.position;
      (position as { x: number }).x = 0;
      position = d.game.runner(1)!.position;
    };
    play({ wave: 1, script, depth: 0, maxTicks: 15 }, []);
    expect(position?.x).not.toBe(0);
  });
});
