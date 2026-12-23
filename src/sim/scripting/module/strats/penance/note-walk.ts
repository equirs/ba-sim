import type { Command, PlayerApi } from "../../core/api";
import { lobbyWalk } from "../moving/lobby-walk";

const LAST_WAVE = 10;

/**
 * Returns the clicks that hold the check while walking: a walk closes the note, whose second opens on the same tick. The
 * last death then ends the wave with the main walking, even on a guessed tick (user). Returns none with more than one
 * interface up, since a walk with one queued doesn't move the main, or in wave 10, which has no next lobby.
 */
export function noteWalk(m: PlayerApi): Command[] {
  const note = m.clicks.read("scrawled-note");
  return note.length > 0 && m.me.interfacesUp <= 1 && m.game.wave < LAST_WAVE ? [...note, lobbyWalk(m)] : [];
}
