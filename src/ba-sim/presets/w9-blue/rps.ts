import type { HealerView, PlayerApi } from "../../core/api";
import { waveTick } from "../../core/time";
import { followsMe } from "../../utils/penance/healer-targets";
import { outlivesPoison } from "../../utils/penance/poison";

// 30s, 36s and 42s, lead these to healer to spam after the restock
const RPS = [5, 6, 7];
// first call healers die to poison by now, the 30s, 36s and 42s need more food
const FIRST_CALL_DEATHS_BY = waveTick(78.0);

/**
 * Returns whether this is the 30s, 36s or 42s. Goes by spawn order if you know it for sure, otherwise by whether poison
 * will kill it by 78.0, which you can tell from its health bar.
 */
export function isRp(p: PlayerApi, healer: HealerView): boolean {
  if (healer.dying || healer.zombie) {
    return false;
  }
  return healer.idCertain ? RPS.includes(healer.id) : outlivesPoison(healer, p.game.tick, FIRST_CALL_DEATHS_BY);
}

/** Returns the rp that's on you, if any. */
export function rpOnMe(p: PlayerApi): HealerView | undefined {
  return p.game.healers.find((healer) => isRp(p, healer) && followsMe(p, healer));
}
