import { HORNS, type HornCall } from "../../sim/wave/horn-calls";
import { ITEM_NAMES, type ItemKind } from "../../sim/items/items";
import type { Role } from "../../sim/game";
import type { MenuOption } from "./menu-options";

// the word each Tell option names its call by (the horns' cache options)
const TELL_WORDS: Readonly<Record<HornCall, string>> = {
  "red-egg": "red",
  "green-egg": "green",
  "blue-egg": "blue",
  controlled: "controlled",
  accurate: "accurate",
  aggressive: "aggressive",
  defensive: "defensive",
  tofu: "tofu",
  crackers: "crackers",
  worms: "worms",
  "poisoned-tofu": "tofu",
  "poisoned-worms": "worms",
  "poisoned-meat": "meat",
};

/** Returns whether the item is a role's calling horn. */
export function isHorn(item: ItemKind): boolean {
  return hornRole(item) !== undefined;
}

// the client puts Use after an item's third option
const USE_PLACE = 3;

/**
 * Returns a horn's options as the cache lists them: a Tell option per call, Medic, then Drop, which the collector's
 * horn lacks, with Use after the third. That puts Use above the collector's Tell-defensive unless the swap moves it
 * below. Medic does nothing.
 */
export function hornOptions(
  item: ItemKind,
  { use, drop }: { readonly use: MenuOption; readonly drop: MenuOption },
  defensiveAboveUse: boolean,
): MenuOption[] {
  const role = hornRole(item);
  if (role === undefined) {
    return [];
  }
  const target = { name: ITEM_NAMES[item], kind: "item" } as const;
  const tells = HORNS[role].calls.map((call): MenuOption => ({
    action: `Tell-${TELL_WORDS[call]}`,
    target,
    command: { type: "tell", call },
  }));
  const medic: MenuOption = { action: "Medic", target, command: null };
  const ops = role === "collector" ? [...tells, medic] : [...tells, medic, drop];
  const place = role === "collector" && defensiveAboveUse ? USE_PLACE + 1 : USE_PLACE;
  return [...ops.slice(0, place), use, ...ops.slice(place)];
}

function hornRole(item: ItemKind): Role | undefined {
  return (Object.keys(HORNS) as Role[]).find((role) => HORNS[role].horn === item);
}
