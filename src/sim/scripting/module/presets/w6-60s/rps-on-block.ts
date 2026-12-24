import type { HealerApi, HealerView, ScriptSteps } from "../../core/api";
import { TICK } from "../../core/time";
import { feedUpTo } from "../../utils/healer/healers";
import { outlivesPoison, type PoisonTracker } from "../../utils/penance/poison";
import type { BlockRun } from "./rps-before-block";

// W6 60s. Rps the healer player feeds from the block during the spam of the 42s and 48s.

/** A healer to spam, the foods it gets and the deadline in seconds. */
export interface SpamFeed {
  readonly id: number;
  readonly foods: number;
  readonly deadline: number;
}

// an rp north, south, east or west of the player, which a food reaches without a step off the block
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

/**
 * Feeds the healer like `feedUpTo`, but an rp beside the player that poison won't kill in time gets a food first.
 * Returns the foods the spammed healer ate.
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
