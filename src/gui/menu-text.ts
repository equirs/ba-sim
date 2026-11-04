import type { MenuText } from "../ui/menu-options";
import type { TextRun } from "./bitmap-font";

export const WHITE = "#ffffff";
// the client's colors for what a menu line acts on
const TARGET_COLORS = { item: "#ff9040", object: "#00ffff", npc: "#ffff00" } as const;

/** Returns a menu line's text runs, with the action in the given color and the target in its kind's. */
export function menuRuns({ action, target }: MenuText, actionColor = WHITE): TextRun[] {
  if (target === null) {
    return [{ text: action, color: actionColor }];
  }
  return [
    { text: `${action} `, color: actionColor },
    { text: target.name, color: TARGET_COLORS[target.kind] },
  ];
}
