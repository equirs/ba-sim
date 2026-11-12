import type { ClickTarget } from "../render/view";
import type { Command } from "../sim/commands";
import type { Role } from "../sim/game";
import type { MenuOption } from "./menu-options";

// the client sends ctrl with every walk and interaction, with no setting to turn it off
export function withCtrl(command: Command, ctrl: boolean): Command {
  return ctrl && (command.type === "walk" || command.type === "interact") ? { ...command, ctrl: true } : command;
}

// shift-click walks instead of taking an item or using an object, like a common menu swap
export function shiftWalk(options: readonly MenuOption[]): MenuOption[] {
  const walk = options.find((option) => option.command?.type === "walk");
  return walk === undefined ? [...options] : [walk, ...options.filter((option) => option !== walk)];
}

// only the defender stocks from their dispenser and fixes traps, and only healers use poisoned food
export function roleCanClick(role: Role, target: ClickTarget): boolean {
  switch (target.kind) {
    case "ground-items":
    case "egg-launcher":
      return true;
    case "dispenser":
    case "trap":
      return role === "defender";
    case "healer-dispenser":
    case "healer":
      return role === "healer";
    case "egg-hopper":
    case "converter":
      return role === "collector";
    case "attacker-dispenser":
    case "fighter":
    case "ranger":
      return role === "attacker";
    default:
      return false;
  }
}
