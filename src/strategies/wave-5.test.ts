import { describe, expect, it } from "vitest";
import { arenaLayout } from "../sim/arena-layout";
import { npcCanSee } from "../sim/map/line-of-sight";
import { waveSeconds } from "../sim/schedule";
import { presetWave } from "../sim/scripting/preset";
import { scriptOf } from "../sim/scripting/script-info";
import { play, sweep, type SweepResult } from "../sim/scripting/sweep";
import { EAST_OF_TRAP } from "../sim/scripting/module/tiles";
import { chebyshev, sameTile, type Tile } from "../sim/tile";
import { preset } from "./catalog";
import mainStallingWithCape from "./w5-cape-main";

const CAPE = preset("Cape 45s");
const LAST_RUNNER = 5;
// the healer spawn sees nothing south of this row
const SEEN_FROM_ROW = 30;
const results = sweep({ ...presetWave(CAPE), depth: 1 });
const unblocked = sweep({
  ...presetWave(CAPE),
  teammates: [{ seat: "main attacker", script: scriptOf(mainStallingWithCape) }],
  depth: 1,
});

function slowestWithLast(direction: string, from = results): number {
  const last = (result: SweepResult) => result.movements.at(-1) === direction;
  return Math.max(
    ...from.filter(last).map((result) => (result.allDeadTick === null ? Infinity : waveSeconds(result.allDeadTick))),
  );
}

describe("cape wave 5", () => {
  it("kills every permutation with a last south runner by 45.0", () => {
    expect(slowestWithLast("s")).toBeLessThanOrEqual(45);
  });

  // the runner reaches the trap food two ticks after the multikill
  it("kills a last east runner by 46.2", () => {
    expect(slowestWithLast("e")).toBeLessThanOrEqual(46.2);
  });

  it("kills a last west runner blocked by the attacker by 46.2, as with a last east runner", () => {
    expect(slowestWithLast("w")).toBeLessThanOrEqual(46.2);
    expect(results.some((result) => result.notes.some((note) => note.label === "repaired the trap"))).toBe(false);
  });

  it("kills a last unblocked west runner by 49.8 with a repair after the multikill", () => {
    expect(slowestWithLast("w", unblocked)).toBeLessThanOrEqual(49.8);
  });

  it("kills every runner as fast when stocking a tick late", () => {
    const late = sweep({ ...presetWave(CAPE, { params: { defender: { stockClick: 1.2 } } }), depth: 1 });
    expect(late.map((result) => result.allDeadTick)).toEqual(results.map((result) => result.allDeadTick));
  });

  it("keeps the attackers at x 26 or less, out of the healer spawn's sight, until the blocker steps out", () => {
    const stray: string[] = [];
    play({ ...presetWave(CAPE), depth: 1 }, ["", "", "", "", "w"], (game) => {
      const attackers = game.participants.filter(({ role }) => role === "attacker");
      attackers.forEach(({ player: { position } }, i) => {
        const steppingOut = i === 1 && game.runners.byId(LAST_RUNNER) !== undefined;
        const uphill = position.y >= SEEN_FROM_ROW && position.x > 26;
        if (!steppingOut && (uphill || npcCanSee(game.map, game.layout.healerSpawn, position))) {
          stray.push(`attacker ${i} at ${position.x},${position.y} on tick ${game.ticks}`);
        }
      });
    });
    expect(stray).toEqual([]);
  });

  it("has the collector head to the tile east of the trap at once and wait there for the wave", () => {
    const tiles: Tile[] = [];
    play({ ...presetWave(CAPE), depth: 1 }, ["", "", "", "", "s"], (game) => {
      tiles.push(game.participants.find(({ role }) => role === "collector")!.player.position);
    });
    const start = tiles[0]!;
    expect(chebyshev(start, arenaLayout(5).startSlots[3]!)).toBeLessThanOrEqual(2);
    const arrival = tiles.findIndex((at) => sameTile(at, EAST_OF_TRAP));
    expect(arrival).toBeGreaterThan(0);
    expect(tiles.slice(arrival).every((at) => sameTile(at, EAST_OF_TRAP))).toBe(true);
  });

  it("stays out of sight of the healer spawning at 12.0", () => {
    expect(results.flatMap((result) => result.notes).filter((note) => note.label.startsWith("seen"))).toEqual([]);
  });
});
