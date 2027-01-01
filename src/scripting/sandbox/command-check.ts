import { EGG_COLORS } from "../../sim/cannon/cannon";
import { EGG_AIMS } from "../../sim/cannon/egg-targets";
import { MAX_CHAT_LENGTH } from "../../sim/wave/chat";
import { EQUIPMENT_SLOTS } from "../../sim/combat/gear";
import type { Command, Target, UseOn } from "../../sim/commands/commands";
import { PLAYED_EMOTES } from "../../sim/commands/emotes";
import { isNpcSpell } from "../../sim/commands/spells";
import { HORNS } from "../../sim/wave/horn-calls";
import { INVENTORY_SIZE } from "../../sim/player/inventory";
import type { Tile } from "../../sim/tile";
import { FOODS, ITEM_NAMES, POISON_FOODS } from "../../sim/items/items";
import { PRAYERS } from "../../sim/wave/prayers";
import { ROCK_OPTIONS } from "../../sim/items/pet-rock";

/** Returns the commands a sandboxed script yielded, or throws if any isn't a command the game can apply. */
export function checkCommands(value: unknown): Command[] {
  if (!Array.isArray(value) || !value.every(isCommand)) {
    throw new Error(`a script yielded something other than commands: ${JSON.stringify(value)}`);
  }
  return value;
}

type Fields = Record<string, unknown>;

const COMMAND_CHECKS: Record<Command["type"], (command: Fields) => boolean> = {
  walk: (command) => isTile(command.target) && isCtrl(command.ctrl),
  interact: (command) => isTarget(command.target) && isCtrl(command.ctrl),
  drop: (command) => isSlot(command.slot),
  destroy: (command) => isSlot(command.slot),
  "confirm-destroy": (command) => typeof command.yes === "boolean",
  swap: (command) => isSlot(command.from) && isSlot(command.to),
  "empty-bag": () => true,
  "use-item": (command) => isSlot(command.from) && isSlot(command.to),
  alch: (command) => (command.spell === "low" || command.spell === "high") && isSlot(command.slot),
  fire: (command) => isEggColor(command.egg) && (EGG_AIMS as readonly unknown[]).includes(command.at),
  "close-launcher": () => true,
  wield: (command) => isSlot(command.slot),
  read: (command) => isSlot(command.slot),
  feel: (command) => isSlot(command.slot),
  drink: (command) => isSlot(command.slot),
  study: (command) => isSlot(command.slot),
  preach: (command) => isSlot(command.slot),
  scan: (command) => isSlot(command.slot),
  "pet-rock": (command) => isSlot(command.slot),
  "rock-option": (command) => (ROCK_OPTIONS as readonly unknown[]).includes(command.option),
  continue: () => true,
  "bond-pouch": () => true,
  "enter-pin": (command) => typeof command.pin === "string" && /^\d{4}$/.test(command.pin),
  "close-interface": (command) => command.escape === undefined || command.escape === true,
  remove: (command) => (EQUIPMENT_SLOTS as readonly unknown[]).includes(command.slot),
  "toggle-spec": () => true,
  "attack-style": (command) => Number.isInteger(command.button),
  tell: (command) => Object.values(HORNS).some(({ calls }) => (calls as readonly unknown[]).includes(command.call)),
  chat: (command) =>
    (command.channel === "public" || command.channel === "friends") &&
    typeof command.text === "string" &&
    command.text.length <= MAX_CHAT_LENGTH,
  emote: (command) => (PLAYED_EMOTES as readonly unknown[]).includes(command.emote),
  "toggle-run": () => true,
  prayer: (command) => (PRAYERS as readonly unknown[]).includes(command.prayer),
  examine: (command) => ["npc", "object", "item"].includes(command.kind as string) && typeof command.name === "string",
};

function isCommand(value: unknown): value is Command {
  const type = isObject(value) ? value.type : null;
  return (
    typeof type === "string" &&
    Object.hasOwn(COMMAND_CHECKS, type) &&
    COMMAND_CHECKS[type as Command["type"]](value as Fields)
  );
}

function isObject(value: unknown): value is Fields {
  return typeof value === "object" && value !== null;
}

const isCtrl = (value: unknown) => value === undefined || value === true;
const isEggColor = (value: unknown) => (EGG_COLORS as readonly unknown[]).includes(value);
const isGroundItem = (target: Fields) => isTile(target.tile) && isItem(target.item);
const isTrap = (target: Fields) => target.trap === "east" || target.trap === "west";

const TARGET_CHECKS: Record<Target["kind"], (target: Fields) => boolean> = {
  "ground-item": isGroundItem,
  dispenser: (target) => target.take === undefined || (FOODS as readonly unknown[]).includes(target.take),
  "healer-dispenser": (target) => target.take === undefined || target.take === "vial" || isPoisonFood(target.take),
  healer: (target) => Number.isInteger(target.id) && isPoisonFood(target.food),
  trap: isTrap,
  launcher: (target) => isTile(target.tile),
  hopper: (target) => isTile(target.tile),
  converter: () => true,
  "attacker-dispenser": () => true,
  attack: (target) => (target.npc === "fighter" || target.npc === "ranger") && typeof target.id === "number",
  use: (target) => isItem(target.item) && isUseOn(target.on),
  scenery: (target) => isTile(target.tile) && typeof target.op === "string",
  cast: (target) => typeof target.spell === "string" && isNpcSpell(target.spell) && isNpcRef(target.npc),
};

function isNpcRef(value: unknown): boolean {
  const npc = isObject(value) ? value : {};
  return ["healer", "runner", "fighter", "ranger"].includes(npc.kind as string) && Number.isInteger(npc.id);
}

const USE_ON_CHECKS: Record<UseOn["kind"], (on: Fields) => boolean> = {
  "ground-item": isGroundItem,
  dispenser: () => true,
  "healer-dispenser": () => true,
  trap: isTrap,
  healer: (on) => Number.isInteger(on.id),
  runner: (on) => Number.isInteger(on.id),
  launcher: (on) => isTile(on.tile),
  hopper: (on) => isTile(on.tile),
  converter: () => true,
  "attacker-dispenser": () => true,
  fighter: (on) => Number.isInteger(on.id),
  ranger: (on) => Number.isInteger(on.id),
  player: (on) => Number.isInteger(on.index),
  object: (on) =>
    Number.isInteger(on.id) &&
    typeof on.name === "string" &&
    isTile(on.tile) &&
    Number.isInteger(on.width) &&
    Number.isInteger(on.height),
};

/** Returns whether the value names something an item can be used on. */
export function isUseOn(value: unknown): boolean {
  const kind = isObject(value) ? value.kind : null;
  return (
    typeof kind === "string" &&
    Object.hasOwn(USE_ON_CHECKS, kind) &&
    USE_ON_CHECKS[kind as UseOn["kind"]](value as Fields)
  );
}

export function isItem(value: unknown): boolean {
  return typeof value === "string" && Object.hasOwn(ITEM_NAMES, value);
}

function isTarget(value: unknown): value is Target {
  const kind = isObject(value) ? value.kind : null;
  return (
    typeof kind === "string" &&
    Object.hasOwn(TARGET_CHECKS, kind) &&
    TARGET_CHECKS[kind as Target["kind"]](value as Fields)
  );
}

function isPoisonFood(value: unknown): boolean {
  return (POISON_FOODS as readonly unknown[]).includes(value);
}

export function isTile(value: unknown): value is Tile {
  const t = value as Record<string, unknown>;
  return typeof value === "object" && value !== null && Number.isInteger(t.x) && Number.isInteger(t.y);
}

function isSlot(value: unknown): boolean {
  return Number.isInteger(value) && (value as number) >= 0 && (value as number) < INVENTORY_SIZE;
}
