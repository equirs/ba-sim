import type { Command } from "../../sim/commands/commands";
import type { MenuOption, MenuText } from "./menu-options";

export interface MenuEntry extends MenuText {
  readonly select: () => void;
  /** The command the entry queues, if any. */
  readonly command?: Command;
  /** The lines that open beside this one on hover. */
  readonly submenu?: readonly MenuEntry[];
}

/** Returns the menu's lines for the options, each choosing its option when picked. */
export function menuEntries(options: readonly MenuOption[], choose: (option: MenuOption) => void): MenuEntry[] {
  return options.map((option) => ({
    action: option.action,
    ...(option.actionColor === undefined ? {} : { actionColor: option.actionColor }),
    target: option.target,
    ...(option.using === undefined ? {} : { using: option.using }),
    ...(option.command === null ? {} : { command: option.command }),
    select: () => choose(option),
  }));
}
