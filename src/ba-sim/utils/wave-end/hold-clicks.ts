import type { Command, PlayerApi } from "../../core/api";

/**
 * Returns a tick's clicks that leave the tablet's second interface up. Without an orb, they leave one open and one
 * queued, and without forcing items, a lone prayer box.
 */
export function stackedHold(m: PlayerApi): Command[] {
  const note = m.clicks.read("scrawled-note");
  const tablet = m.clicks.read("stone-tablet");
  const orb = m.clicks.feel("locator-orb");
  if (note.length > 0 && tablet.length > 0) {
    return [...note, ...tablet, ...(orb.length > 0 ? orb : tablet)];
  }
  const notes = [...note, ...m.clicks.read("translated-note")];
  return notes.length > 0 ? notes : loneHold(m, 0);
}

/**
 * Returns a tick's clicks that leave one interface open for a death to break. Escape closes one of a stack of two, two
 * tablet reads leave the tablet's second, and a prayer leaves its box.
 */
export function loneHold(m: PlayerApi, up: number): Command[] {
  const tablet = m.clicks.read("stone-tablet");
  if (up >= 2) {
    return [m.clicks.closeInterface()];
  }
  return tablet.length > 0 ? [...tablet, ...tablet] : [m.clicks.prayer("Smite")];
}
