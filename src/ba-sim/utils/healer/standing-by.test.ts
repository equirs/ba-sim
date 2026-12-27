import { describe, expect, it } from "vitest";
import type { ScriptSteps } from "../../../scripting/script";
import { play } from "../../../scripting/run/sweep";
import type { HealerApi, Tile } from "../../core/api";
import { chebyshev } from "../../core/tile";
import { HEALER_SPAWN } from "../../tiles";
import * as w10 from "../../tiles/w10";
import { standBy } from "./standing-by";

// a healer that never spawns on time
const UNSPAWNED = 9;

// how far the player stands from the healer, or from the tile with none out, on each tick from the time
function distances(wave: number, healerId: number, from: number, tile: Tile): number[] {
  const seen: number[] = [];
  const healer = function* (h: HealerApi): ScriptSteps {
    yield* standBy(h, healerId, () => {
      const at = h.game.healer(healerId)?.position ?? tile;
      if (h.time >= from) {
        seen.push(chebyshev(h.me.position, at));
      }
      return h.time >= from + 6.0;
    });
  };
  play({ wave, scripts: { healer }, depth: 0, seed: 1, maxTicks: 60 }, []);
  return seen;
}

describe("standing by", () => {
  it("waits by the cave for a healer that hasn't spawned", () => {
    expect(Math.max(...distances(1, UNSPAWNED, 15.0, HEALER_SPAWN))).toBeLessThanOrEqual(4);
  });

  it("waits between the spawns on wave 10", () => {
    const toHealers = distances(10, UNSPAWNED, 15.0, w10.HEALER_SPAWN);
    const toSettle = distances(10, UNSPAWNED, 15.0, w10.BETWEEN_SPAWNS);
    expect(Math.max(...toHealers)).toBeLessThanOrEqual(4);
    expect(Math.max(...toSettle)).toBeLessThanOrEqual(3);
  });

  it("keeps near a healer that is out", () => {
    expect(Math.max(...distances(1, 1, 18.0, HEALER_SPAWN))).toBeLessThanOrEqual(4);
  });
});
