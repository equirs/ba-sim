import type { ClickTarget, NpcAttackOptions } from "../../render/view";
import type { Command } from "../../sim/commands/commands";
import type { Role } from "../../sim/game";
import type { MenuOption } from "./menu-options";
import type { AttackOption } from "../plugins/target-lines";

// the client sends ctrl with every walk and interaction, with no setting to turn it off
export function withCtrl(command: Command, ctrl: boolean): Command {
  return ctrl && (command.type === "walk" || command.type === "interact") ? { ...command, ctrl: true } : command;
}

// shift-click walks instead of taking an item or using an object, like a common menu swap
export function shiftWalk(options: readonly MenuOption[]): MenuOption[] {
  const walk = options.find((option) => option.command?.type === "walk");
  return walk === undefined ? [...options] : [walk, ...options.filter((option) => option !== walk)];
}

/**
 * Returns whether the role sees the target's options. Only the defender fixes traps, and only the collector loads the
 * hoppers. Every role sees the item machines' and converter's options, which the server refuses to other roles. Attack
 * has its own setting.
 */
export function roleOperates(role: Role, target: ClickTarget): boolean {
  switch (target.kind) {
    case "trap":
      return role === "defender";
    case "egg-hopper":
      return role === "collector";
    default:
      return true;
  }
}

/** Returns where the role's menus put Attack. */
export function attackOptionFor(role: Role, setting: NpcAttackOptions): AttackOption {
  if (setting !== "role") {
    return setting;
  }
  return role === "attacker" ? "left-click" : "hidden";
}
