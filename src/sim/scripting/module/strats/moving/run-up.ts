import type { PlayerApi, ScriptSteps, Tile } from "../../core/api";
import { sameTile } from "../../core/tile";
import { RUN_UP_WEST_START } from "../../tiles";

// the run-up turns north from here, out of the healer spawn's sight (user)
const RUN_UP_TURN_X = 26;

/**
 * Runs west toward the run-up tile and turns north for `home` once at x <= 26, as attackers and collectors do from
 * wave 2 on (user). A walk already headed for the run-up tile carries on.
 */
export function* runUpWest(p: PlayerApi, home: Tile): ScriptSteps {
  const heading = p.me.destination !== null && sameTile(p.me.destination, RUN_UP_WEST_START);
  if (!heading) {
    yield* p.send(p.clicks.walk(RUN_UP_WEST_START));
  }
  yield* p.waitUntil(() => p.me.position.x <= RUN_UP_TURN_X);
  yield* p.startWalking(home);
}
