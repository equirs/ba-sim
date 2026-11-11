import type { ClickTarget } from "../render/view";
import type { AlchSpell, Command, TrapName, UseOn, Target as InteractTarget } from "../sim/commands";
import type { Game } from "../sim/game";
import { hornOptions, isHorn } from "./horn-menu";
import { isArmour, isFood, isGear, isPoisonFood, ITEM_NAMES, type ItemKind } from "../sim/items";
import type { Tile } from "../sim/tile";
import type { HealerInfoOptions } from "../render/healer-info";
import {
  defenderDispenserLines,
  DEFENDER_MACHINE,
  HEALER_MACHINE,
  healerDispenserLines,
  type TargetLines,
} from "./dispenser-menu";
import { HEALER, healerTarget } from "./healer-menu";
import { asksToDestroy } from "../sim/destroy-confirm";

/** What a menu option acts on, which the client colors by kind. */
export interface MenuTarget {
  readonly name: string;
  readonly kind: "item" | "object" | "npc" | "player" | "tile" | "spell";
  /** A color that replaces the kind's. */
  readonly color?: string;
  /** The target's health from 0 to 1, which colors a share of the name, or undefined if unknown. */
  readonly health?: number;
  /** Debug info after the name, each part in its own color. */
  readonly suffix?: readonly SuffixRun[];
}

export interface SuffixRun {
  readonly text: string;
  readonly color: string;
}

/** A menu line's words: what it does, and what to, if anything. */
export interface MenuText {
  readonly action: string;
  /** The selected item's name, in the client's "Use item -> target" lines. */
  readonly using?: string;
  /** Whether what's used is a spell, which the client colors differently. */
  readonly usingSpell?: boolean;
  readonly target: MenuTarget | null;
}

export interface MenuOption extends MenuText {
  /** The command the option queues, or null for one only the interface acts on (e.g. Examine). */
  readonly command: Command | null;
  /** The inventory slot the option selects to use on something. */
  readonly useSlot?: number;
  /** The spell the option selects to cast on something. */
  readonly selectSpell?: AlchSpell;
  /** What the option does in the interface alone (e.g. changing a filter). */
  readonly act?: () => void;
}

export interface MenuContext {
  /** The inventory item selected to use on something, which limits the menu to its uses. */
  readonly selected?: ItemKind | null;
  /** Whether the healer dispenser's Take-Meat sits below Take-Worms instead of last. */
  readonly takeMeatBelowWorms?: boolean;
  /** The called egg, whose Take line takes its color. */
  readonly calledEgg?: ItemKind | null;
  /** Merges Take lines of one kind of item, e.g. "Take Red egg x 2". */
  readonly collapseGroundItems?: boolean;
  /** The healer info that lines on a healer show, or null to show only the name. */
  readonly healerInfo?: HealerInfoOptions | null;
}

/** Returns the line as the menu writes it, e.g. "Take Crackers". */
export function menuLabel({ action, using, target }: MenuText): string {
  const words = using === undefined ? [action] : [action, using, "->"];
  const named = target === null ? [] : [target.name, ...(target.suffix ?? []).map(({ text }) => text)];
  return [...words, ...named].join(" ");
}

/** The spellbook's names for the alchemy spells. */
export const ALCH_SPELLS: Readonly<Record<AlchSpell, string>> = {
  low: "Low Level Alchemy",
  high: "High Level Alchemy",
};

/** Returns the client's mouseover text for a selected spell with nothing to cast it on. */
export function selectedSpellText(spell: AlchSpell): MenuText {
  return { ...selectedSpellLine(spell), target: null };
}

function selectedSpellLine(spell: AlchSpell) {
  return { action: "Cast", using: ALCH_SPELLS[spell], usingSpell: true };
}

/** Returns the line for casting the selected spell on the slot's item, if it holds one. */
export function castOptions(slots: readonly (ItemKind | null)[], slot: number, spell: AlchSpell): MenuOption[] {
  const item = slots[slot];
  if (item === null || item === undefined) {
    return [];
  }
  const target = { name: ITEM_NAMES[item], kind: "item" } as const;
  return [{ ...selectedSpellLine(spell), target, command: { type: "alch", spell, slot } }];
}

/** Returns the client's mouseover text for a selected item with nothing to use it on. */
export function selectedItemText(item: ItemKind): MenuText {
  return { action: "Use", using: ITEM_NAMES[item], target: null };
}

/** Returns the mouseover text for the item or spell selected to use on something, or null when none is. */
export function selectionText(
  slots: readonly (ItemKind | null)[],
  selectedSlot: number | null,
  spell: AlchSpell | null,
): MenuText | null {
  if (spell !== null) {
    return selectedSpellText(spell);
  }
  const item = selectedSlot === null ? null : (slots[selectedSlot] ?? null);
  return item === null ? null : selectedItemText(item);
}

/**
 * Returns the right-click options for the targets under the pointer and the tile there, top first. The top option is
 * the left-click action.
 */
export function menuOptions(
  game: Game,
  targets: readonly ClickTarget[],
  t: Tile | null,
  context: MenuContext = {},
): MenuOption[] {
  const { selected = null } = context;
  const lines = targets.map((target) =>
    selected === null ? targetLines(game, target, context) : { actions: useOptions(game, target, selected, context) },
  );
  // the client offers no walk while an item is selected, and a click off a target cancels it
  const walk: MenuOption[] =
    t !== null && selected === null
      ? [{ action: "Walk here", target: null, command: { type: "walk", target: t } }]
      : [];
  return [
    ...lines.flatMap(({ actions }) => actions),
    ...walk,
    ...lines.flatMap(({ examines }) => examines ?? []),
    ...lines.flatMap(({ last }) => last ?? []),
  ];
}

/**
 * Returns the options for an inventory item, top first. Defender food drops on left-click, as defenders set up with
 * menu swaps, and other items select to use. Shift-click destroys food. The vial has Destroy in place of Drop. The horn's calls aren't simulated. With an item
 * selected, the only option uses it on this one, and the selected item itself has none.
 */
export function itemOptions(
  slots: readonly (ItemKind | null)[],
  slot: number,
  shift: boolean,
  selectedSlot: number | null = null,
): MenuOption[] {
  const item = slots[slot];
  if (selectedSlot !== null) {
    return useOnItemOptions(slots, selectedSlot, slot);
  }
  if (item === null || item === undefined) {
    return [];
  }
  if (isHorn(item)) {
    return hornOptions(item, slot);
  }
  if (item === "collection-bag") {
    return [{ action: "Empty", target: { name: ITEM_NAMES[item], kind: "item" }, command: { type: "empty-bag" } }];
  }
  return heldItemOptions(item, slot, shift);
}

// an item's own options, with shift putting Destroy first where it has one
function heldItemOptions(item: ItemKind, slot: number, shift: boolean): MenuOption[] {
  const target = { name: ITEM_NAMES[item], kind: "item" } as const;
  const use: MenuOption = { action: "Use", target, command: null, useSlot: slot };
  const drop: MenuOption = { action: "Drop", target, command: { type: "drop", slot } };
  const destroy: MenuOption = { action: "Destroy", target, command: { type: "destroy", slot } };
  if (isFood(item)) {
    return shift ? [destroy, drop] : [drop, destroy];
  }
  if (isPoisonFood(item)) {
    return shift ? [destroy, use, drop] : [use, drop, destroy];
  }
  if (asksToDestroy(item)) {
    return [use, destroy];
  }
  if (isGear(item)) {
    const action = isArmour(item) ? "Wear" : "Wield";
    return [{ action, target, command: { type: "wield", slot } }, use, drop];
  }
  return [use, drop];
}

function useOnItemOptions(slots: readonly (ItemKind | null)[], from: number, to: number): MenuOption[] {
  const [using, item] = [slots[from], slots[to]];
  if (from === to || !using || !item) {
    return [];
  }
  return [
    {
      action: "Use",
      using: ITEM_NAMES[using],
      target: { name: ITEM_NAMES[item], kind: "item" },
      command: { type: "use-item", from, to },
    },
  ];
}

type NoUseTarget = Extract<
  ClickTarget,
  { kind: "egg-hopper" | "converter" | "attacker-dispenser" | "fighter" | "ranger" }
>;

function takesNoUsedItems(target: ClickTarget): target is NoUseTarget {
  return ["egg-hopper", "converter", "attacker-dispenser", "fighter", "ranger"].includes(target.kind);
}

// a line for each thing the target holds. Only a healer's food on a penance healer does anything
function useOptions(game: Game, target: ClickTarget, item: ItemKind, context: MenuContext): MenuOption[] {
  if (takesNoUsedItems(target)) {
    return [];
  }
  const line = (name: string, kind: MenuTarget["kind"], on: UseOn, shown: MenuTarget = { name, kind }): MenuOption => ({
    action: "Use",
    using: ITEM_NAMES[item],
    target: shown,
    command: {
      type: "interact",
      target:
        on.kind === "healer" && isPoisonFood(item)
          ? { kind: "healer", id: on.id, food: item }
          : { kind: "use", item, on },
    },
  });
  switch (target.kind) {
    case "ground-items":
      return game.ground
        .at(target.tile)
        .map((stack) =>
          line(ITEM_NAMES[stack.kind], "item", { kind: "ground-item", tile: target.tile, item: stack.kind }),
        );
    case "dispenser":
      return [line(DEFENDER_MACHINE, "object", target)];
    case "healer-dispenser":
      return [line(HEALER_MACHINE, "object", target)];
    case "trap":
      return [line(trapName(game, target.trap), "object", target)];
    case "healer":
      return [line(HEALER, "npc", target, healerTarget(game, target.id, context.healerInfo ?? null))];
    case "runner":
      return [line("Penance Runner", "npc", target)];
    case "egg-launcher":
      return [line("Egg launcher", "npc", target)];
    case "player":
      return [line(playerName(game, target.index), "player", target)];
    case "object":
      return [line(target.name, "object", target)];
  }
}

// the sim has no accounts, so a player goes by their role
function playerName(game: Game, index: number): string {
  const role = game.participants[index]!.role;
  return role.charAt(0).toUpperCase() + role.slice(1);
}

function singleLine(target: NoUseTarget | Extract<ClickTarget, { kind: "egg-launcher" }>): MenuOption {
  const object = (action: string, name: string, command: InteractTarget): MenuOption => ({
    action,
    target: { name, kind: "object" },
    command: { type: "interact", target: command },
  });
  switch (target.kind) {
    case "egg-launcher":
      return object("Shoot", "Egg launcher", { kind: "launcher", tile: target.tile });
    case "egg-hopper":
      return object("Load", "Egg hopper", { kind: "hopper", tile: target.tile });
    case "converter":
      return object("Convert", "Collector Converter", target);
    case "attacker-dispenser":
      return object("Take-Arrows", "Attacker item machine", target);
    default:
      return {
        action: "Attack",
        target: { name: target.kind === "fighter" ? "Penance Fighter" : "Penance Ranger", kind: "npc" },
        command: { type: "interact", target: { kind: "attack", npc: target.kind, id: target.id } },
      };
  }
}

// the colors BA Minigame's menu highlight gives each egg
const EGG_MENU_COLORS: Partial<Record<ItemKind, string>> = {
  "red-egg": "#ff2323",
  "green-egg": "#00ff00",
  "blue-egg": "#3c7cf0",
};

function takeLines(game: Game, at: Tile, { calledEgg = null, collapseGroundItems = false }: MenuContext): MenuOption[] {
  const items = game.ground.at(at);
  const shown = collapseGroundItems
    ? items.filter((item, i) => items.findIndex(({ kind }) => kind === item.kind) === i)
    : items;
  return shown.map(({ kind }) => {
    const count = items.filter((item) => item.kind === kind).length;
    const color = kind === calledEgg ? EGG_MENU_COLORS[kind] : undefined;
    return {
      action: "Take",
      target: {
        name: collapseGroundItems && count > 1 ? `${ITEM_NAMES[kind]} x ${count}` : ITEM_NAMES[kind],
        kind: "item",
        ...(color === undefined ? {} : { color }),
      },
      command: { type: "interact", target: { kind: "ground-item", tile: at, item: kind } },
    };
  });
}

function targetLines(game: Game, target: ClickTarget, context: MenuContext): TargetLines {
  if (takesNoUsedItems(target)) {
    return { actions: [singleLine(target)] };
  }
  switch (target.kind) {
    case "ground-items":
      return { actions: takeLines(game, target.tile, context) };
    case "dispenser":
      return defenderDispenserLines();
    case "healer-dispenser":
      return healerDispenserLines(context.takeMeatBelowWorms ?? false);
    case "trap":
      return { actions: fixOptions(game, target.trap) };
    case "egg-launcher":
      return { actions: [singleLine(target)] };
    // these only take used items
    case "healer":
    case "runner":
    case "player":
    case "object":
      return { actions: [] };
  }
}

function fixOptions(game: Game, name: TrapName): MenuOption[] {
  const trap = game.traps[name];
  if (!trap.needsRepair) {
    return [];
  }
  return [
    {
      action: "Fix",
      target: { name: trapName(game, name), kind: "object" },
      command: { type: "interact", target: { kind: "trap", trap: name } },
    },
  ];
}

function trapName(game: Game, name: TrapName): string {
  return game.traps[name].charges === 0 ? "Broken trap" : "Runner trap";
}
