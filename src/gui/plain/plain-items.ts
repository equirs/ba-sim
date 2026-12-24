import { ARMOUR, ARROWS, ITEM_NAMES, POTIONS, SKILLCAPES, WEAPONS, type ItemKind } from "../../sim/items/items";
import { PLAIN } from "./plain-colors";

// an inventory icon's size, as the client's
const ICON = { width: 36, height: 32 };
const SELECTED_OUTLINE = "#ffffff";

const KIND_COLORS: Partial<Record<ItemKind, string>> = {
  "red-egg": PLAIN.egg.red,
  "green-egg": PLAIN.egg.green,
  "blue-egg": PLAIN.egg.blue,
  crackers: "#b8862f",
  tofu: "#d8d2b8",
  worms: "#b85f5f",
  "poisoned-tofu": "#8a4fc4",
  "poisoned-worms": "#2f9e3a",
  "poisoned-meat": "#9be08a",
  logs: "#7a5230",
  hammer: "#8a8f96",
};

// a color by kind of item: eggs and food by their own, then weapons, armour, capes, arrows and potions
function colorOf(kind: ItemKind): string {
  const own = KIND_COLORS[kind];
  if (own !== undefined) {
    return own;
  }
  const groups: [readonly ItemKind[], string][] = [
    [WEAPONS, "#9aa3ad"],
    [ARMOUR, "#6f7d8f"],
    [SKILLCAPES, "#a3463a"],
    [ARROWS, "#b0a080"],
    [Object.values(POTIONS).flat(), "#8a5fb8"],
  ];
  return groups.find(([kinds]) => kinds.includes(kind))?.[1] ?? "#a89470";
}

// the arrows and the vial's doses would share initials
const ABBREVIATIONS: Partial<Record<ItemKind, string>> = {
  "bullet-arrow": "Bul",
  "field-arrow": "Fld",
  "blunt-arrow": "Blu",
  "barbed-arrow": "Bar",
  "vial-1": "HV1",
  "vial-2": "HV2",
  "vial-3": "HV3",
  "vial-4": "HV4",
};

// the name's initials, or its first letters for one word, e.g. "Poisoned tofu" -> "PT"
function abbreviation(kind: ItemKind): string {
  const own = ABBREVIATIONS[kind];
  if (own !== undefined) {
    return own;
  }
  const words = ITEM_NAMES[kind].replace(/[()]/g, "").split(/\s+/);
  return words.length === 1
    ? words[0]!.slice(0, 3)
    : words
        .map((word) => word[0]!.toUpperCase())
        .join("")
        .slice(0, 3);
}

function icon(kind: ItemKind, selected: boolean): ImageBitmap {
  const canvas = new OffscreenCanvas(ICON.width, ICON.height);
  const ctx = canvas.getContext("2d")!;
  ctx.beginPath();
  ctx.roundRect(4, 3, ICON.width - 8, ICON.height - 6, 6);
  ctx.fillStyle = colorOf(kind);
  ctx.fill();
  ctx.lineWidth = selected ? 2 : 1;
  ctx.strokeStyle = selected ? SELECTED_OUTLINE : PLAIN.edge;
  ctx.stroke();
  ctx.font = "bold 10px sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillStyle = PLAIN.edge;
  ctx.fillText(abbreviation(kind), ICON.width / 2, ICON.height / 2 + 1, ICON.width - 8);
  return canvas.transferToImageBitmap();
}

/** Returns a plain icon for each item, and the same outlined as the client draws an item selected with Use. */
export function plainItems(kinds: readonly ItemKind[]): {
  items: Record<ItemKind, ImageBitmap>;
  selectedItems: Record<ItemKind, ImageBitmap>;
} {
  const items = Object.fromEntries(kinds.map((kind) => [kind, icon(kind, false)]));
  const selectedItems = Object.fromEntries(kinds.map((kind) => [kind, icon(kind, true)]));
  return { items, selectedItems } as {
    items: Record<ItemKind, ImageBitmap>;
    selectedItems: Record<ItemKind, ImageBitmap>;
  };
}
