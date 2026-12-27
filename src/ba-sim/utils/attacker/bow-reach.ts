import type { AttackerApi, CombatNpcView } from "../../core/api";
import { chebyshev } from "../../core/tile";
import { BOW_RANGE } from "./fighting";

// how many ticks before the player runs into range they click the attack, so it goes off on the tick they arrive
const CLICK_AHEAD = 3;

/** Returns how many ticks along the player's path the npc comes into the bow's range, or Infinity past a few ticks. */
export function ticksToBowRange(a: AttackerApi, { position }: CombatNpcView): number {
  const path = [a.me.position, ...a.previewLandings().slice(0, CLICK_AHEAD)];
  const ticks = path.findIndex((at) => chebyshev(at, position) <= BOW_RANGE);
  return ticks === -1 ? Infinity : ticks;
}
