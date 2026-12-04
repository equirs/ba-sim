import type { Point } from "../../render/camera";
import type { EggColor } from "../../sim/cannon/cannon";
import type { EggAim } from "../../sim/cannon/egg-targets";

/** An egg the launcher's menu lists. The sim has no omega eggs, so their line does nothing. */
export type LauncherEgg = EggColor | "omega";

/** One egg's line in a column: its name, which takes the click, its count, and its model widget. */
export interface LauncherLine {
  readonly egg: LauncherEgg;
  /** The menu option, e.g. "Poison egg". */
  readonly action: string;
  readonly label: { readonly text: string; readonly at: Point };
  readonly countAt: Point;
  /** The model widget's layer, which the GUI export writes as widget-495-<layer>.png. */
  readonly model: string;
}

/** A column of the menu, with the penance it aims at in a dome above its lines. */
export interface LauncherColumn {
  readonly at: EggAim | "queen";
  /** The menu option's target, e.g. "-> Healer". */
  readonly target: string;
  readonly portrait: string;
  readonly lines: readonly LauncherLine[];
}

const LABELS: Record<LauncherEgg, string> = { green: "Poison", red: "Explosive", blue: "Stun", omega: "Omega" };
const line = (egg: LauncherEgg, model: string, label: Point, countAt: Point): LauncherLine => {
  const text = LABELS[egg];
  return { egg, action: `${text} egg`, label: { text, at: label }, countAt, model };
};

/** Interface 495's widgets from the cache, with places relative to its container (495.2). */
export const LAUNCHER_COLUMNS: readonly LauncherColumn[] = [
  {
    at: "healer",
    target: "-> Healer",
    portrait: "3",
    lines: [
      line("green", "4", { x: 32, y: 6 }, { x: 0, y: 12 }),
      line("red", "6", { x: 32, y: 36 }, { x: 0, y: 41 }),
      line("blue", "8", { x: 32, y: 67 }, { x: 0, y: 72 }),
    ],
  },
  {
    at: "runner",
    target: "-> Runner",
    portrait: "10",
    lines: [
      line("green", "11", { x: 130, y: 6 }, { x: 96, y: 12 }),
      line("red", "13", { x: 130, y: 36 }, { x: 96, y: 41 }),
      line("blue", "15", { x: 130, y: 67 }, { x: 96, y: 72 }),
    ],
  },
  {
    at: "fighter",
    target: "-> Fighter",
    portrait: "17",
    lines: [
      line("green", "18", { x: 226, y: 6 }, { x: 194, y: 12 }),
      line("red", "20", { x: 226, y: 36 }, { x: 194, y: 41 }),
      line("blue", "22", { x: 226, y: 67 }, { x: 194, y: 72 }),
    ],
  },
  {
    at: "ranger",
    target: "-> Ranger",
    portrait: "24",
    lines: [
      line("green", "25", { x: 322, y: 6 }, { x: 290, y: 12 }),
      line("red", "27", { x: 322, y: 36 }, { x: 290, y: 41 }),
      line("blue", "29", { x: 322, y: 67 }, { x: 290, y: 72 }),
    ],
  },
  {
    at: "queen",
    target: "-> Queen",
    portrait: "31",
    // the sim has no omega eggs, so this shows the dark egg (model 20542) the game shows for none
    lines: [line("omega", "32-20542", { x: 416, y: 68 }, { x: 384, y: 72 })],
  },
];

/** The menu's model widget layers, which the GUI export writes as images. */
export const LAUNCHER_MODEL_LAYERS: readonly string[] = LAUNCHER_COLUMNS.flatMap(({ portrait, lines }) => [
  portrait,
  ...lines.map(({ model }) => model),
]);

export const LABEL_SIZE = { width: 78, height: 28 } as const;
export const COUNT_SIZE = { width: 30, height: 16 } as const;
// the yellow of the labels and counts, and the labels' color under the pointer (client script 45)
export const TEXT_COLOR = "#b9b900";
export const HOVERED_TEXT_COLOR = "#ffff00";
/** The text that shows instead of the columns while the hopper is empty (495.1), centered in its box. */
export const EMPTY_TEXT = {
  text: "There are no eggs in the hopper.",
  width: 489,
  height: 96,
  color: "#000000",
} as const;
/** The close button (495.47), whose sprite lights under the pointer (client script 44). */
export const CLOSE_BUTTON = { at: { x: 454, y: 0 }, width: 26, height: 23 } as const;
