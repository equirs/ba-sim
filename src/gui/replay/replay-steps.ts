import type { Point } from "../../render/camera";
import type { AlchSpell, Command } from "../../sim/commands/commands";
import type { NpcSpell } from "../../sim/commands/spells";
import type { Role } from "../../sim/game";
import { HORNS } from "../../sim/wave/horn-calls";
import type { ItemKind } from "../../sim/items/items";
import { menuEntries } from "../../ui/menus/context-menu";
import type { MenuOption } from "../../ui/menus/menu-options";
import { EMOTES } from "../tabs/emote-list";
import type { ReplayStep, TimedStep } from "./replay-player";
import type { SideTab } from "../tabs/side-panel-layout";

// how long the hand takes from one part of a click to the next, e.g. from selecting food to clicking the healer
const STEP_MS = 150;
// how long a right-click menu stays open before its line is picked
const MENU_MS = 350;

/** An inventory item chosen to use on something. */
export interface UsedItem {
  readonly slot: number;
  readonly item: ItemKind;
}

/** An inventory item or a spell chosen to use on something in the game view. */
export type Used = UsedItem | { readonly spell: NpcSpell };

/** What a replayed click needs from the game view: where it lands, and the options there. */
export interface ReplayScene {
  /** Where the click lands in the game view, or null when it is out of sight. */
  readonly point: Point | null;
  /** Returns the game view's options at a point, with an item chosen to use or none. */
  optionsAt(point: Point, used: Used | null, shift: boolean): readonly MenuOption[];
}

// the spacing of the points tried when looking for an option in an interface
const PROBE_STEP = 3;

/** Returns the middle of the points in the area that pass the test, or null if none does. */
export function middleOf(
  area: { readonly x: number; readonly y: number; readonly width: number; readonly height: number },
  test: (point: Point) => boolean,
): Point | null {
  let box: { left: number; right: number; top: number; bottom: number } | null = null;
  for (let y = area.y; y < area.y + area.height; y += PROBE_STEP) {
    for (let x = area.x; x < area.x + area.width; x += PROBE_STEP) {
      if (test({ x, y })) {
        box =
          box === null
            ? { left: x, right: x, top: y, bottom: y }
            : {
                left: Math.min(box.left, x),
                right: Math.max(box.right, x),
                top: Math.min(box.top, y),
                bottom: Math.max(box.bottom, y),
              };
      }
    }
  }
  return box === null ? null : { x: (box.left + box.right) / 2, y: (box.top + box.bottom) / 2 };
}

/** Where a replayed click can land, and the options the player would see there. */
export interface ReplaySurface {
  /** Where the click lands in the game view, or null when it is out of sight or under the interface. */
  readonly scenePoint: Point | null;
  /** Returns the game view's options at a point, with an item chosen to use or none. */
  sceneOptions(point: Point, used: Used | null, shift: boolean): readonly MenuOption[];
  readonly slots: readonly (ItemKind | null)[];
  readonly role: Role;
  slotCenter(slot: number): Point;
  slotOptions(slot: number, shift: boolean): readonly MenuOption[];
  /** Returns the middle of the option that matches in a tab or in the interface open in the chatbox, or null. */
  find(where: Exclude<SideTab, "inventory"> | "chatbox", match: (option: MenuOption) => boolean): Point | null;
}

/**
 * Returns the steps that show a recorded command as the player would have clicked it. Early steps open the menu before
 * the player knows the call, so a call goes through the menu even when it is the left-click.
 */
export function replaySteps(command: Command, surface: ReplaySurface, early = false): TimedStep[] {
  switch (command.type) {
    case "walk":
    case "interact":
      return sceneSteps(command, surface);
    case "emote":
    case "cape-emote":
    case "uri-transform":
      return emoteSteps(command);
    default:
      if (CHATBOX_CLICKS.has(command.type)) {
        const point = surface.find("chatbox", matches(command));
        return point === null ? [] : [at(0, { kind: "interface", point, cross: true })];
      }
      return panelSteps(command, surface, early);
  }
}

// the clicks on an interface in the chatbox
const CHATBOX_CLICKS: ReadonlySet<Command["type"]> = new Set<Command["type"]>([
  "fire",
  "close-launcher",
  "confirm-destroy",
  "rock-option",
  "continue",
  "close-interface",
]);

// the clicks on an inventory item's own options
type SlotClick = Extract<
  Command,
  { type: "drop" | "destroy" | "wield" | "read" | "feel" | "drink" | "study" | "preach" | "scan" | "pet-rock" }
>;
const SLOT_CLICKS: ReadonlySet<Command["type"]> = new Set<SlotClick["type"]>([
  "drop",
  "destroy",
  "wield",
  "read",
  "feel",
  "drink",
  "study",
  "preach",
  "scan",
  "pet-rock",
]);

function panelSteps(command: Command, surface: ReplaySurface, early: boolean): TimedStep[] {
  if (SLOT_CLICKS.has(command.type)) {
    return slotSteps(command, (command as SlotClick).slot, surface, false);
  }
  switch (command.type) {
    case "tell":
      return slotSteps(command, surface.slots.indexOf(HORNS[surface.role].horn), surface, early);
    case "swap":
      return [at(0, toInventory), at(STEP_MS, { kind: "press", slot: command.from })];
    case "use-item":
      return useItemSteps(command.from, command.to);
    case "alch":
      return alchSteps(command.spell, command.slot, surface);
    case "attack-style":
    case "toggle-spec":
      return litAtOnceSteps("combat", command, surface);
    case "prayer":
      return litAtOnceSteps("prayer", command, surface);
    case "bond-pouch":
      return tabButtonSteps("account", command, surface, true);
    default:
      // a PIN's digits are the client's, so only the pad's last click sends it, and it isn't shown
      return [];
  }
}

const toInventory: ReplayStep = { kind: "tab", tab: "inventory" };
const back: ReplayStep = { kind: "return" };
const noSelection: ReplayStep = { kind: "select", slot: null, spell: null };

function at(afterMs: number, step: ReplayStep): TimedStep {
  return { afterMs, step };
}

// a click in the game view, after choosing the item it uses, through the right-click menu unless it is the left-click
function sceneSteps(command: Extract<Command, { type: "walk" | "interact" }>, surface: ReplaySurface): TimedStep[] {
  const used = usedItem(command, surface.slots);
  const choose = used === null ? [] : chooseSteps(used, surface);
  const lead = used === null ? 0 : "spell" in used ? 2 * STEP_MS : STEP_MS;
  const point = surface.scenePoint;
  if (point === null) {
    return used === null ? [] : [...choose, at(lead, noSelection)];
  }
  const click = [{ kind: "cross", point, red: command.type === "interact" } as const, ...(used ? [noSelection] : [])];
  const { options, line } = pickedLine(command, (shift) => surface.sceneOptions(point, used, shift));
  if (line <= 0) {
    return [...choose, ...click.map((step) => at(lead, step))];
  }
  const menu: ReplayStep = { kind: "menu", entries: menuEntries(options, () => {}), point, line };
  return [
    ...choose,
    at(lead, menu),
    ...[{ kind: "close-menu" } as const, ...click].map((step) => at(lead + MENU_MS, step)),
  ];
}

// the item held down in the inventory, or the spell clicked in the spellbook
function chooseSteps(used: Used, surface: ReplaySurface): TimedStep[] {
  if ("slot" in used) {
    return [at(0, toInventory), at(0, { kind: "select", slot: used.slot, spell: null })];
  }
  const point = surface.find("spellbook", (option) => option.selectSpell === used.spell);
  return [
    at(0, { kind: "tab", tab: "spellbook" }),
    ...(point === null ? [] : [at(STEP_MS, { kind: "interface", point, cross: true } as const)]),
    at(STEP_MS, { kind: "select", slot: null, spell: used.spell }),
  ];
}

// the food a feed uses, the item used on something, or the spell cast at an NPC
function usedItem(command: Command, slots: readonly (ItemKind | null)[]): Used | null {
  if (command.type !== "interact") {
    return null;
  }
  const { target } = command;
  if (target.kind === "cast") {
    return { spell: target.spell };
  }
  const item = target.kind === "healer" ? target.food : target.kind === "use" ? target.item : null;
  const slot = item === null ? -1 : slots.indexOf(item);
  return item === null || slot === -1 ? null : { slot, item };
}

// a left-click on the slot holds the item down, and any other option goes through the right-click menu
function slotSteps(command: Command, slot: number, surface: ReplaySurface, menuFirst: boolean): TimedStep[] {
  if (slot === -1) {
    return [];
  }
  const { options, line } = pickedLine(command, (shift) => surface.slotOptions(slot, shift));
  if (line === -1 || (line === 0 && !menuFirst)) {
    return [at(0, toInventory), at(STEP_MS, { kind: "press", slot })];
  }
  const menu: ReplayStep = {
    kind: "menu",
    entries: menuEntries(options, () => {}),
    point: surface.slotCenter(slot),
    line,
  };
  return [at(0, toInventory), at(STEP_MS, menu), at(STEP_MS + MENU_MS, { kind: "close-menu" })];
}

function useItemSteps(from: number, to: number): TimedStep[] {
  return [
    at(0, toInventory),
    at(0, { kind: "press", slot: from }),
    at(0, { kind: "select", slot: from, spell: null }),
    at(STEP_MS, { kind: "press", slot: to }),
    at(STEP_MS, noSelection),
  ];
}

// the spell in the spellbook, which opens the inventory (client script 2617), then the item. The cast reopens the
// spellbook as it lands, and the player goes back to the inventory
function alchSteps(spell: AlchSpell, slot: number, surface: ReplaySurface): TimedStep[] {
  const point = surface.find("spellbook", (option) => option.selectSpell === spell);
  return [
    at(0, { kind: "cast" }),
    at(0, { kind: "tab", tab: "spellbook" }),
    ...(point === null ? [] : [at(STEP_MS, { kind: "interface", point, cross: true })]),
    at(STEP_MS, { kind: "select", slot: null, spell }),
    at(2 * STEP_MS, toInventory),
    at(3 * STEP_MS, { kind: "press", slot }),
    at(3 * STEP_MS, noSelection),
  ];
}

// a click the tab shows lighting the button (e.g. a style button or prayer at once, the spec bar on the tick) needs no
// cross
function litAtOnceSteps(tab: "combat" | "prayer", command: Command, surface: ReplaySurface): TimedStep[] {
  return tabButtonSteps(tab, command, surface, false);
}

function tabButtonSteps(
  tab: "combat" | "prayer" | "account",
  command: Command,
  surface: ReplaySurface,
  cross: boolean,
): TimedStep[] {
  const point = surface.find(tab, matches(command));
  const click = point === null ? [] : [at(STEP_MS, { kind: "interface", point, cross } as const)];
  return [at(0, { kind: "tab", tab }), ...click, at(2 * STEP_MS, back)];
}

const EMOTE_NAMES = { emote: "Zombie Hand", "cape-emote": "Skill Cape", "uri-transform": "Uri transform" } as const;

function emoteSteps(command: Extract<Command, { type: keyof typeof EMOTE_NAMES }>): TimedStep[] {
  const index = EMOTES.findIndex((emote) => emote.name === EMOTE_NAMES[command.type]);
  return [at(0, { kind: "tab", tab: "emotes" }), at(STEP_MS, { kind: "emote", index }), at(2 * STEP_MS, back)];
}

// the command's line in the options, or the top line if shift-click puts it there (e.g. Walk here over an egg)
function pickedLine(
  command: Command,
  optionsWith: (shift: boolean) => readonly MenuOption[],
): { readonly options: readonly MenuOption[]; readonly line: number } {
  const options = optionsWith(false);
  const line = options.findIndex(matches(command));
  if (line <= 0) {
    return { options, line };
  }
  const shifted = optionsWith(true);
  return shifted.findIndex(matches(command)) === 0 ? { options: shifted, line: 0 } : { options, line };
}

function matches(command: Command): (option: MenuOption) => boolean {
  const key = commandKey(command);
  return (option) => option.command !== null && commandKey(option.command) === key;
}

// a command's fields in a fixed order, without ctrl, which only changes how a walk runs
function commandKey(command: Command): string {
  return JSON.stringify(command, (field, value: unknown) => {
    if (field === "ctrl") {
      return undefined;
    }
    if (typeof value !== "object" || value === null || Array.isArray(value)) {
      return value;
    }
    return Object.fromEntries(Object.entries(value).sort(([a], [b]) => a.localeCompare(b)));
  });
}
