import type { HealerApi } from "../../core/api";
import { heardChat } from "../../utils/calls/chat-calls";
import { foodsEaten, hasDied } from "../../utils/penance/last-seen";

/** The healer player's chat call for a healer left short of its code, for a teammate to relure to the cannon. */
export const RP_CALL = "rp";

/**
 * Returns how many of the owed foods the healer player can give while keeping one of the call for another healer's
 * first food, e.g. the 36s's, which keeps the next reserve on time. The first time that cuts a healer short, the player
 * calls "rp", and the healer gets the rest after the restock.
 *
 * @example
 * ```ts
 * import { healerScript } from "ba-sim";
 * import { feedUpTo } from "ba-sim/utils/healer";
 * import { foodsSparingOne } from "ba-sim/presets";
 *
 * export default healerScript({
 *   id: "spare",
 *   name: "Spare one",
 *   role: "healer",
 *   waves: [8],
 *   *run(h) {
 *     yield* feedUpTo(h, 3, foodsSparingOne(h, 2, 6));
 *   },
 * });
 * ```
 */
export function foodsSparingOne(h: HealerApi, owed: number, savedFor: number): number {
  if (h.heard === null) {
    return owed;
  }
  const saved = foodsEaten(h, savedFor) === 0 && !hasDied(h, savedFor) ? 1 : 0;
  const foods = Math.min(owed, Math.max(h.me.count(h.heard) - saved, 0));
  if (foods < owed && !calledRp(h)) {
    h.chat(RP_CALL);
  }
  return foods;
}

/** Returns whether the healer player called "rp" this wave. */
export function calledRp(h: HealerApi): boolean {
  return heardChat(h, RP_CALL, { mine: true });
}
