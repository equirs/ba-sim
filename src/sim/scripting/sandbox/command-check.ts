import type { Command, Target } from "../../commands";
import { INVENTORY_SIZE } from "../../inventory";
import { ITEM_NAMES } from "../../items";
import { STALLS } from "../../stalls";

/** Returns the commands a sandboxed script yielded, or throws if any isn't a command the game can apply. */
export function checkCommands(value: unknown): Command[] {
  if (!Array.isArray(value) || !value.every(isCommand)) {
    throw new Error(`a script yielded something other than commands: ${JSON.stringify(value)}`);
  }
  return value;
}

type Fields = Record<string, unknown>;

const COMMAND_CHECKS: Record<Command["type"], (command: Fields) => boolean> = {
  walk: (command) => isTile(command.target),
  interact: (command) => isTarget(command.target),
  drop: (command) => isSlot(command.slot),
  destroy: (command) => isSlot(command.slot),
  swap: (command) => isSlot(command.from) && isSlot(command.to),
  stall: (command) => typeof command.stall === "string" && Object.hasOwn(STALLS, command.stall),
  emote: () => true,
  "toggle-run": () => true,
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

function isTarget(value: unknown): value is Target {
  const target = value as Record<string, unknown>;
  switch (typeof value === "object" && value !== null ? target.kind : null) {
    case "ground-item":
      return isTile(target.tile) && typeof target.item === "string" && Object.hasOwn(ITEM_NAMES, target.item);
    case "dispenser":
      return true;
    case "trap":
      return target.trap === "east" || target.trap === "west";
    default:
      return false;
  }
}

function isTile(value: unknown): boolean {
  const t = value as Record<string, unknown>;
  return typeof value === "object" && value !== null && Number.isInteger(t.x) && Number.isInteger(t.y);
}

function isSlot(value: unknown): boolean {
  return Number.isInteger(value) && (value as number) >= 0 && (value as number) < INVENTORY_SIZE;
}
