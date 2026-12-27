import type { PlayerApi } from "../../core/api";
import { heardChat } from "../../utils/calls/chat-calls";
import { TICK } from "../../core/time";
import { STALL_TICKS } from "../../mechanics";

/** Returns what healer types for this end around the call change, e.g. "63" for 63.6. */
export function xSevenEndCall(end: number): string {
  return `${Math.floor(end)}`;
}

// healer types "63" for this
const THREE_X_END = 63.6;
const TWO_X_END = 66.0;

/** Returns the end healer called, or 2x's end if they haven't called one yet. */
export function xSevenEnd(p: PlayerApi): number {
  return heardChat(p, xSevenEndCall(THREE_X_END), { role: "healer" }) ? THREE_X_END : TWO_X_END;
}

/** Returns when main clicks strength cape for the called end, e.g. 54.0 for 63.6. */
export function xSevenCapeAt(p: PlayerApi): number {
  return capeClickFor(xSevenEnd(p));
}

/**
 * Returns when main capes, going by healer's call (e.g. 54.0 for "63"), or null if there's no call yet. You can shoot
 * on this time, the egg lands during the stall.
 * If main calls "66" on 3x, they're waiting to see the 54s's target, so it moves to 56.4.
 */
export function xSevenCalledCapeClick(p: PlayerApi): number | null {
  if (heardChat(p, xSevenEndCall(TWO_X_END), { role: "attacker" })) {
    return capeClickFor(TWO_X_END);
  }
  const called = [THREE_X_END, TWO_X_END].some((end) => heardChat(p, xSevenEndCall(end), { role: "healer" }));
  return called ? xSevenCapeAt(p) : null;
}

/** Returns main's call for playing it safe: wait for the 54s and cape at 56.4, like 2x. */
export function xSevenCautiousCall(): string {
  return xSevenEndCall(TWO_X_END);
}

/** Returns when to click strength cape for this end, e.g. 56.4 for 66.0. */
export function capeClickFor(end: number): number {
  return end - TICK * (STALL_TICKS["strength-cape"] + 1);
}
