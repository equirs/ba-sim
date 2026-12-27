import type { PlayerApi } from "../../core/api";
import { heardChat } from "../../utils/calls/chat-calls";
import { TICK } from "../../core/time";
import { STALL_TICKS } from "../../mechanics";

// the 3x code's end, which the healer player types as "63"
const THREE_X_END = 63.6;
const TWO_X_END = 66.0;

/** Returns the on-time end the W7 X healer player types around the call change, e.g. "63" for 63.6, as typed. */
export function xSevenEndCall(end: number): string {
  return `${Math.floor(end)}`;
}

/** Returns the W7 X code's on-time end from the healer player's call, the 2x code's until they make one. */
export function xSevenEnd(p: PlayerApi): number {
  return heardChat(p, xSevenEndCall(THREE_X_END), { role: "healer" }) ? THREE_X_END : TWO_X_END;
}

/** Returns the main's strength cape click for the on-time end, e.g. 54.0 for 63.6. */
export function xSevenCapeAt(p: PlayerApi): number {
  return capeClickFor(xSevenEnd(p));
}

/**
 * Returns the main's cape click once the healer player called an on-time end (e.g. "63" for 54.0), which teammates can
 * shoot on, since the shot lands in the stall. The main's "66" in the 3x code moves it to the 2x code's 56.4, when they
 * wait for the 54s's target. Returns null before the call.
 */
export function xSevenCalledCapeClick(p: PlayerApi): number | null {
  if (heardChat(p, xSevenEndCall(TWO_X_END), { role: "attacker" })) {
    return capeClickFor(TWO_X_END);
  }
  const called = [THREE_X_END, TWO_X_END].some((end) => heardChat(p, xSevenEndCall(end), { role: "healer" }));
  return called ? xSevenCapeAt(p) : null;
}

/** Returns the main's call that they wait for the 54s like the 2x code, which moves the cape to 56.4. */
export function xSevenCautiousCall(): string {
  return xSevenEndCall(TWO_X_END);
}

/** Returns the strength cape's click for an on-time end, e.g. 56.4 for 66.0. */
export function capeClickFor(end: number): number {
  return end - TICK * (STALL_TICKS["strength-cape"] + 1);
}
