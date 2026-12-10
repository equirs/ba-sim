import type { HealerView, PlayerApi } from "../../core/api";
import { waveTick } from "../../core/time";
import { followsMe } from "../penance/healer-targets";
import { outlivesPoison } from "../penance/poison";

// the 30s, 36s and 42s, which the team leads to the healer player's spam after the restock
const RPS = [5, 6, 7];
// the first call's healers die on their poison by then (codes), while the 30s, 36s and 42s need the spam's food
const FIRST_CALL_DEATHS_BY = waveTick(78.0);

/**
 * Returns whether the healer is one of the 30s, 36s and 42s the team leads to the spam: by its spawn order when the
 * player knows it for sure, else by its health bar and poison, as its poison alone won't kill it by 78.0, unlike the
 * first call's healers. Their health bars make it plain, even when the player can't tell which is which (user).
 */
export function isRp(p: PlayerApi, healer: HealerView): boolean {
  if (healer.dying || healer.zombie) {
    return false;
  }
  return healer.idCertain ? RPS.includes(healer.id) : outlivesPoison(healer, p.game.tick, FIRST_CALL_DEATHS_BY);
}

/** Returns the rp lured onto the player, if any. */
export function rpOnMe(p: PlayerApi): HealerView | undefined {
  return p.game.healers.find((healer) => isRp(p, healer) && followsMe(p, healer));
}
