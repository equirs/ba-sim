import type { MenuText } from "../ui/menus/menu-options";
import type { TextRun } from "../render/text-run";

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

// Monster Menu HP's default colors
const HP_COLOR = "#ff0000";
const MISSING_HP_COLOR = "#808080";

/** Returns a menu line's text runs, with the action in the given color and the target in its kind's or by its health. */
export function menuRuns({ action, actionColor: own, using, usingSpell, target }: MenuText, color = WHITE): TextRun[] {
  const actionColor = own ?? color;
  const runs: TextRun[] =
    using === undefined
      ? [{ text: action, color: actionColor }]
      : [
          { text: `${action} `, color: actionColor },
          { text: using, color: usingSpell ? TARGET_COLORS.spell : TARGET_COLORS.item },
          { text: " ->", color: actionColor },
        ];
  if (target === null) {
    return runs;
  }
  const name =
    target.health === undefined
      ? [{ text: target.name, color: target.color ?? TARGET_COLORS[target.kind] }]
      : healthRuns(target.name, target.health);
  const suffix = (target.suffix ?? []).flatMap((run) => [{ text: " ", color: run.color }, run]);
  return [...runs, { text: " ", color: actionColor }, ...name, ...suffix];
}

// as Monster Menu HP colors a name: a share of the letters by health in red, and the rest in gray
function healthRuns(text: string, health: number): TextRun[] {
  const split = Math.round(text.length * health);
  return [
    { text: text.slice(0, split), color: HP_COLOR },
    { text: text.slice(split), color: MISSING_HP_COLOR },
  ].filter((run) => run.text !== "");
}
