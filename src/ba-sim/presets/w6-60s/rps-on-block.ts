import type { HealerApi, HealerView, ScriptSteps } from "../../core/api";
import { TICK } from "../../core/time";
import { feedUpTo } from "../../utils/healer/healers";
import { outlivesPoison, type PoisonTracker } from "../../utils/penance/poison";
import type { BlockRun } from "./rps-before-block";

// W6 60s: rps from the block while spamming the 42s and 48s.

/** Who to spam, how many foods, and until when (in seconds). */
export interface SpamFeed {
  readonly id: number;
  readonly foods: number;
  readonly deadline: number;
}

/**
 * Like `feedUpTo`, but if there's an rp beside you that won't die in time, feed it first. Returns how many foods the
 * spammed healer ate.
 */
export function* spamWithRps(
  h: HealerApi,
  tracker: PoisonTracker,
  rps: Pick<BlockRun, "rps" | "deathAfter">,
  { id, foods, deadline }: SpamFeed,
): ScriptSteps<number> {
  let fed = 0;
  while (fed < foods && h.time < deadline - TICK / 2 && h.game.healer(id) !== undefined) {
    const rp = rpBeside(h, tracker, rps);
    if (rp !== undefined) {
      const before = h.game.tick;
      yield* feedUpTo(h, rp.id, 1, { deadline: Math.min(deadline, h.time + 2 * TICK) });
      if (h.game.tick === before) {
        break;
      }
      continue;
    }
    const ate = yield* feedUpTo(h, id, 1, { deadline });
    if (ate === 0) {
      break;
    }
    fed += ate;
  }
  return fed;
}

// rp directly n/s/e/w of you, can feed it without stepping off the block
function rpBeside(
  h: HealerApi,
  tracker: PoisonTracker,
  rps: Pick<BlockRun, "rps" | "deathAfter">,
): HealerView | undefined {
  tracker.update(h.game.tick, h.game.healers);
  const me = h.me.position;
  return h.game.healers.find(
    (healer) =>
      rps.rps.includes(healer.id) &&
      Math.abs(healer.position.x - me.x) + Math.abs(healer.position.y - me.y) === 1 &&
      outlivesPoison(healer, h.game.tick, rps.deathAfter, tracker.estimate(healer)),
  );
}
