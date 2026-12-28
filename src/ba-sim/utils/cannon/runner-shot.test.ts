import { describe, expect, it } from "vitest";
import type { PlayerApi, RunnerView, Tile } from "../../core/api";
import { tile } from "../../core/tile";
import { EAST_OF_TRAP } from "../../tiles";
import { outlivesTrap } from "./runner-shot";

const runner = (sighting: number, position: Tile, dying = false) =>
  ({ sighting, id: sighting, position, dying }) as unknown as RunnerView;

const scene = (runners: RunnerView[], charges: number) =>
  ({ game: { runners, traps: { east: { charges }, west: { charges: 2 } } } }) as unknown as PlayerApi;

const FAR_WEST = tile(EAST_OF_TRAP.x - 12, EAST_OF_TRAP.y);

describe("runners that outlive the trap", () => {
  it("picks the runner away from the stack while the trap has charges", () => {
    const stacked = runner(1, EAST_OF_TRAP);
    const stray = runner(2, FAR_WEST);
    const p = scene([stacked, stray], 2);
    expect([stacked, stray].map((each) => outlivesTrap(p, each, EAST_OF_TRAP))).toEqual([false, true]);
  });

  it("picks no runner while they are all on the stack", () => {
    const stacked = [runner(1, EAST_OF_TRAP), runner(2, EAST_OF_TRAP)];
    expect(stacked.some((each) => outlivesTrap(scene(stacked, 2), each, EAST_OF_TRAP))).toBe(false);
  });

  it("picks any runner once the trap is empty or the rest are dying", () => {
    const left = runner(1, EAST_OF_TRAP);
    expect(outlivesTrap(scene([left, runner(2, FAR_WEST)], 0), left, EAST_OF_TRAP)).toBe(true);
    expect(outlivesTrap(scene([left, runner(2, FAR_WEST, true)], 2), left, EAST_OF_TRAP)).toBe(true);
  });
});
