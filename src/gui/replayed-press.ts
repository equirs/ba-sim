import type { Command } from "../sim/commands";

/** Returns the inventory slot a recorded click presses, which a replay shows held down, or null for other clicks. */
export function pressedSlot(command: Command): number | null {
  switch (command.type) {
    case "drop":
    case "destroy":
    case "alch":
      return command.slot;
    case "swap":
      return command.from;
    case "use-item":
      return command.to;
    default:
      return null;
  }
}
