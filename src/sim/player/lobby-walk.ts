import type { Participant } from "../game";
import type { Seat } from "./scroll-order";

/** Returns the seats whose players have a path left to walk. */
export function walkingSeats(participants: readonly Participant[]): Seat[] {
  return participants.flatMap(({ player, seat }) => (player.path.length > 0 && seat !== undefined ? [seat] : []));
}
