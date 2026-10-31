import type { ArenaLayout } from "./arena-layout";
import type { Role } from "./game";
import type { Tile } from "./tile";

/** A place on the team, which sets the player's role. */
export type Seat = "main attacker" | "2nd attacker" | "healer" | "2nd healer" | "collector" | "leech" | "defender";
export type TeammateSeat = Exclude<Seat, "defender">;

export const SEAT_ROLES: Record<Seat, Role> = {
  "main attacker": "attacker",
  "2nd attacker": "attacker",
  healer: "healer",
  "2nd healer": "healer",
  collector: "collector",
  // the leech only idles, so any role works
  leech: "collector",
  defender: "defender",
};

/** The seats in scroll order, from the scroller in slot 1. Each lists the defender last, where the game spawns them. */
export const SCROLL_ORDERS = {
  AAHCD: ["main attacker", "2nd attacker", "healer", "collector", "defender"],
  AHHCD: ["main attacker", "healer", "2nd healer", "collector", "defender"],
  ACHLD: ["main attacker", "collector", "healer", "leech", "defender"],
} as const satisfies Record<string, readonly Seat[]>;

export type ScrollOrder = keyof typeof SCROLL_ORDERS;

export function seatsOf(order: ScrollOrder): readonly Seat[] {
  return SCROLL_ORDERS[order];
}

/** Returns the tile the seat spawns on, or null if the scroll order has no such seat. */
export function startTile(layout: ArenaLayout, order: ScrollOrder, seat: Seat): Tile | null {
  const slot = seatsOf(order).indexOf(seat);
  return slot === -1 ? null : layout.startSlots[slot]!;
}

/** Returns whether the seat leads the team, whose stalls delay the wave. */
export function isScroller(order: ScrollOrder, seat: Seat): boolean {
  return seatsOf(order)[0] === seat;
}
