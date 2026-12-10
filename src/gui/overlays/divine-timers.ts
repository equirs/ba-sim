import type { ItemKind, PotionKind } from "../../sim/items/items";
import { boostTicksLeft, DIVINE_TICKS } from "../../sim/items/potions";
import type { Player } from "../../sim/player/player";
import type { GuiAssets } from "../gui-assets";
import type { InfoBox } from "./infoboxes";

const TICK_MS = 600;
// a timer turns red with less than a tenth of its time left
const LOW_SHARE = 0.1;
const WHITE = "#ffffff";
const LOW = "#ff0000";
// the 4-dose potion each timer shows
const ICONS: Readonly<Record<PotionKind, ItemKind>> = {
  "divine-super-combat": "divine-super-combat-4",
  "divine-ranging": "divine-ranging-4",
};

/**
 * Returns Timers & Buffs' divine potion timers: each boost's time left as "m:ss", in the order the potions were last
 * drunk. Time counts down between ticks by the tick's progress.
 */
export function divineTimers(assets: GuiAssets, player: Player, ticks: number, progress: number): InfoBox[] {
  const total = Math.floor((DIVINE_TICKS * TICK_MS) / 1000);
  return [...player.drunkOn.keys()].flatMap((potion) => {
    const left = boostTicksLeft(player, potion, ticks);
    if (left === 0) {
      return [];
    }
    const seconds = Math.floor(((left - progress) * TICK_MS) / 1000);
    const text = `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
    return [{ image: assets.items[ICONS[potion]], text, color: seconds < total * LOW_SHARE ? LOW : WHITE }];
  });
}
