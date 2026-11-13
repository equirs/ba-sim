import type { Point } from "../render/camera";
import type { Command } from "../sim/commands";

// how long a replayed inventory click holds its item down
const PRESS_MS = 100;

/** The inventory item a replayed click holds down for a moment, as the client shows a live press. */
export class ReplayedPress {
  private press: { readonly slot: number; readonly until: number } | null = null;

  /** Holds the slot the command presses, if any, and returns whether it does. */
  show(command: Command, now: number): boolean {
    const slot = pressedSlot(command);
    this.press = slot === null ? this.press : { slot, until: now + PRESS_MS };
    return slot !== null;
  }

  held(now: number): { readonly slot: number; readonly offset: Point } | null {
    const press = this.press;
    return press !== null && now < press.until ? { slot: press.slot, offset: { x: 0, y: 0 } } : null;
  }
}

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
