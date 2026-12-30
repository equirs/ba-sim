import type { PlayerApi, ScriptSteps } from "../../core/api";
import { RESERVE_WAIT } from "../../tiles";
import { heardChat } from "../../utils/calls/chat-calls";
import { lastHealerOut } from "../../utils/penance/spawn-timing";
import { likelyTarget } from "../../utils/penance/target-guesses";
import { walkGuarded } from "./bad-blue";

/** Main types this in public chat from the cannon ramp if it's holding rps, so coll lures the 8th instead. */
export const LURE_CALL = "lure";

/** Returns whether main called for a lure and nobody has the 8th yet. */
export function needsLure(p: PlayerApi): boolean {
  return heardChat(p, LURE_CALL, { role: "attacker" }) && !eighthLured(p);
}

function eighthLured(p: PlayerApi): boolean {
  const eighth = p.game.healer(p.game.healersTotal);
  return lastHealerOut(p) && (eighth === undefined || eighth.dying || likelyTarget(p, eighth) !== null);
}

// walk from the launcher to the lure tile
const STEP_OUT_TICKS = 4;

/** Returns whether to stand in the 8th's los now, because it's out or it may spawn on the next check. */
export function lureDue(p: PlayerApi): boolean {
  const spawnsSoon = p.game.nextSpawnCheckTick - p.game.tick <= STEP_OUT_TICKS;
  return needsLure(p) && (lastHealerOut(p) || spawnsSoon);
}

/** Stand in the 8th's los until it has a target, or the check passes without it. */
export function* lureTheEighth(p: PlayerApi): ScriptSteps {
  p.note("lures the 8th");
  yield* walkGuarded(p, RESERVE_WAIT);
  yield* p.waitUntil(() => !lureDue(p), Infinity);
}
