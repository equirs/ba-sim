import type { Point } from "../../render/camera";
import type { ForcingItem } from "../../sim/items/items";
import type { Size } from "../gui-canvas";
import { NOTE_LINES, TABLET_LINES } from "./scroller-interface-texts";

/**
 * An interface in the main modal slot over the game view: a note (222), the stone tablet's overlay (748), or Nuff's
 * certificate's front (123) or back (424).
 */
export type MainModal =
  | { readonly kind: "note"; readonly item: Exclude<ForcingItem, "stone-tablet"> }
  | { readonly kind: "tablet" }
  | { readonly kind: "certificate" }
  | { readonly kind: "back" };

type FontName = "quill8" | "plain11" | "plain12" | "fairySmall";

/** A text widget, whose lines center in its width unless it aligns left. */
export interface Line extends Point {
  readonly width: number;
  readonly font: FontName;
  /** The widget's own color, over the layout's. */
  readonly color?: string;
  readonly alignLeft?: true;
  /** The gap between lines a <br> starts, where the widget sets one. */
  readonly lineHeight?: number;
}

export interface Layout {
  /** The model widgets, each drawn as an image the size of the slot. */
  readonly images: readonly string[];
  /** Each text widget by child. */
  readonly lines: Readonly<Record<number, Line>>;
  readonly color: string;
  readonly shadow: boolean;
  /** The close button's box. */
  readonly close: Point & Size;
}

// from the widget dumps, in the slot: 222's lines are children 1 to 11, and 748's are 3 to 13 in a box centered 3 right
export const LAYOUTS: Readonly<Record<MainModal["kind"], Layout>> = {
  note: {
    images: ["222-0"],
    lines: lineTops([54, 78, 102, 125, 147, 169, 191, 214, 235, 256, 278], 1, (child) => ({
      x: child === 1 ? 69 : 70,
      width: 340,
      font: "quill8",
    })),
    color: "#362407",
    shadow: false,
    close: { x: 414, y: 44, width: 26, height: 23 },
  },
  tablet: {
    images: ["748-1-46830"],
    lines: lineTops([71, 88, 105, 123, 141, 159, 177, 195, 213, 231, 249], 3, () => ({
      x: 61,
      width: 394,
      font: "plain12",
    })),
    color: "#ffcc33",
    shadow: true,
    close: { x: 462, y: 32, width: 26, height: 23 },
  },
  certificate: {
    images: ["123-0"],
    lines: {
      2: { x: 131, y: 100, width: 264, font: "quill8" },
      3: { x: 130, y: 116, width: 265, font: "quill8" },
      4: { x: 207, y: 187, width: 191, font: "plain11", lineHeight: 14 },
    },
    color: "#eb9a2f",
    shadow: true,
    close: { x: 467, y: 23, width: 23, height: 23 },
  },
  back: {
    images: ["424-0"],
    lines: { 4: { x: 239, y: 37, width: 32, font: "fairySmall", lineHeight: 29 } },
    color: "#989686",
    shadow: true,
    close: { x: 482, y: 1, width: 26, height: 23 },
  },
};

// the text of Nuff's interfaces, which the cache holds
const CERTIFICATE_LINES: Readonly<Record<number, string>> = {
  2: "Certificate of Advanced Healing",
  3: "From PoxStead College.",
  4: "Signed Dr Foster-MMD, PRD<br>Head Of<br>Magical Healing.",
};
const BACK_LINES: Readonly<Record<number, string>> = {
  4: [
    "THE GODFATHER",
    "ATTACKED US.",
    " WE HAVE",
    "FLED TO SAFETY.",
    " IF YOU ARE LOYAL TO ",
    " HER MAJESTY, FIND",
    "US BY USING",
    "COORDINATES",
    "AIR DLR DJQ AJS",
  ].join("<br>"),
};

/** Returns the modal's text by child widget. */
export function modalTexts(modal: MainModal): Readonly<Record<number, string>> {
  switch (modal.kind) {
    case "tablet":
      return TABLET_LINES;
    case "certificate":
      return CERTIFICATE_LINES;
    case "back":
      return BACK_LINES;
    default:
      return NOTE_LINES[modal.item];
  }
}

function lineTops(
  tops: readonly number[],
  firstChild: number,
  line: (child: number) => Omit<Line, "y">,
): Record<number, Line> {
  return Object.fromEntries(tops.map((y, i) => [firstChild + i, { ...line(firstChild + i), y }]));
}
