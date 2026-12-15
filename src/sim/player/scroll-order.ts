import type { ArenaLayout } from "../arena-layout";
import type { Game, Role } from "../game";
import type { Tile } from "../tile";
import type { Player } from "./player";

/** A place on the team, which sets the player's role. Scroll orders can name it differently (see {@link seatName}). */
export type Seat = "main attacker" | "2nd attacker" | "healer" | "2nd healer" | "collector" | "leech" | "defender";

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
  AHHCD: ["main attacker", "2nd healer", "healer", "collector", "defender"],
  ACHLD: ["main attacker", "collector", "healer", "leech", "defender"],
} as const satisfies Record<string, readonly Seat[]>;

export type ScrollOrder = keyof typeof SCROLL_ORDERS;

// the seats' names in orders that differ from the seat's own, e.g. duo heal's main healer
const SEAT_NAMES: Partial<Record<ScrollOrder, Partial<Record<Seat, string>>>> = {
  AHHCD: { "main attacker": "attacker", healer: "main healer" },
  ACHLD: { "main attacker": "attacker" },
};

/** Returns the seat's name in the scroll order, e.g. "attacker" for the main attacker in a leech. */
export function seatName(order: ScrollOrder, seat: Seat): string {
  return SEAT_NAMES[order]?.[seat] ?? seat;
}

/** Returns the seat's name with a capital, for labels. */
export function seatLabel(order: ScrollOrder, seat: Seat): string {
  const name = seatName(order, seat);
  return name.charAt(0).toUpperCase() + name.slice(1);
}

/** Returns the name the seat's player goes by in the game, with each word capitalized (e.g. "Main Attacker"). */
export function displayName(order: ScrollOrder, seat: Seat): string {
  return seatName(order, seat).replace(/\b\w/g, (letter) => letter.toUpperCase());
}

export function seatsOf(order: ScrollOrder): readonly Seat[] {
  return SCROLL_ORDERS[order];
}

/** A place in the scroll order, from the scroller in slot 1 to the defender in slot 5. */
export type Slot = 1 | 2 | 3 | 4 | 5;

/** Returns the seat's slot, or null if the scroll order has no such seat. */
export function slotOf(order: ScrollOrder, seat: Seat): Slot | null {
  const index = seatsOf(order).indexOf(seat);
  return index === -1 ? null : ((index + 1) as Slot);
}

/** Returns the tile the seat spawns on, or null if the scroll order has no such seat. */
export function startTile(layout: ArenaLayout, order: ScrollOrder, seat: Seat): Tile | null {
  const slot = slotOf(order, seat);
  return slot === null ? null : layout.startSlots[slot - 1]!;
}

/** Returns whether the seat leads the team, whose stalls delay the wave. */
export function isScroller(order: ScrollOrder, seat: Seat): boolean {
  return seatsOf(order)[0] === seat;
}

/** Returns whether the player scrolls, which lets their stalls and interfaces hold the wave. */
export function scrolls(game: Game, player: Player): boolean {
  return game.participants.some((participant) => participant.player === player && participant.scroller);
}
