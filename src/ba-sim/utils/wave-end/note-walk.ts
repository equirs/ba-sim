import type { Command, PlayerApi } from "../../core/api";
import { lobbyWalk } from "./lobby-walk";

const LAST_WAVE = 10;

/**
 * Returns the clicks that hold the check while walking. The walk closes the note, and its second interface opens on the
 * same tick. The last death then ends the wave with the main walking, even if its tick was a guess. Returns none with
 * more than one interface up, since a walk doesn't move the main while one is queued. Also returns none in wave 10,
 * which has no next lobby.
 */
export function noteWalk(m: PlayerApi): Command[] {
  const note = m.clicks.read("scrawled-note");
  return note.length > 0 && m.me.interfacesUp <= 1 && m.game.wave < LAST_WAVE ? [...note, lobbyWalk(m)] : [];
}
