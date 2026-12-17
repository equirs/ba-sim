import type { PlayerApi, ScriptSteps, Tile } from "../../core/api";
import { sameTile, tile } from "../../core/tile";
import { RUN_UP_WEST_START } from "../../tiles";

/** A run-up out of the healer spawn's sight: the tile players run west for, and the x where they turn north for home. */
export interface RunUp {
  readonly start: Tile;
  readonly turnX: number;
}

/** The run-up from wave 2 on (user). */
export const RUN_UP_WEST: RunUp = { start: RUN_UP_WEST_START, turnX: 26 };

/**
 * Wave 10's attacker run-up: straight northwest from the dispenser to (17,31), turning north there with no stop, since
 * its healer spawn sees more of the west side (user).
 */
export const TEN_RUN_UP: RunUp = { start: tile(17, 31), turnX: 17 };

/**
 * Runs west toward the run-up's start and turns north for `home` once at the run-up's x. A walk already headed for the
 * start carries on.
 */
export function* runUpWest(p: PlayerApi, home: Tile, { start, turnX }: RunUp = RUN_UP_WEST): ScriptSteps {
  const heading = p.me.destination !== null && sameTile(p.me.destination, start);
  if (!heading) {
    yield* p.send(p.clicks.walk(start));
  }
  yield* p.waitUntil(() => p.me.position.x <= turnX);
  yield* p.startWalking(home);
}
