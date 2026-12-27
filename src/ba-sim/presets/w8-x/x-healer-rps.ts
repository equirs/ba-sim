import type { HealerApi } from "../../core/api";
import { heardChat } from "../../utils/calls/chat-calls";
import { foodsEaten, hasDied } from "../../utils/penance/last-seen";

/** Healer calls this if someone is short on food, so a teammate can relure it to the cannon. */
export const RP_CALL = "rp";

/**
 * Returns how many of the owed foods you can give while saving one for another healer's first food, e.g. the 36s's, so
 * the next reserve is on time.
 * Calls "rp" the first time someone is left short, feed them the rest after the restock.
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

/** Returns whether you've called "rp" this wave. */
export function calledRp(h: HealerApi): boolean {
  return heardChat(h, RP_CALL, { mine: true });
}
