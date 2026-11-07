import type { MenuText } from "../ui/menu-options";
import type { TextRun } from "./bitmap-font";

export const WHITE = "#ffffff";
// the client's colors for what a menu line acts on
const TARGET_COLORS = {
  item: "#ff9040",
  object: "#00ffff",
  npc: "#ffff00",
  player: "#ffffff",
  tile: "#ffffff",
  spell: "#00ff00",
} as const;

/** Returns a menu line's text runs, with the action in the given color and the target in its kind's. */
export function menuRuns({ action, using, usingSpell, target }: MenuText, actionColor = WHITE): TextRun[] {
  const runs: TextRun[] =
    using === undefined
      ? [{ text: action, color: actionColor }]
      : [
          { text: `${action} `, color: actionColor },
          { text: using, color: usingSpell ? TARGET_COLORS.spell : TARGET_COLORS.item },
          { text: " ->", color: actionColor },
        ];
  return target === null
    ? runs
    : [
        ...runs,
        { text: " ", color: actionColor },
        { text: target.name, color: target.color ?? TARGET_COLORS[target.kind] },
      ];
}
