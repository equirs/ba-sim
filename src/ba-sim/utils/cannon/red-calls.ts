import type { PlayerApi } from "../../core/api";
import { lastChat } from "../calls/chat-calls";
import { HOPPER_CAP } from "../../mechanics";

const ONE_EACH = "1 each";
// with at least this many reds, the defender and 2nd attacker shoot 1 each; with one fewer, only the defender shoots 1
const ONE_EACH_FROM = 4;
const DEFENDER_ONLY = 3;

/**
 * Returns the collector's call for how many reds the defender and 2nd attacker shoot before the main's cape, based on
 * the reds the collector has. One stays loaded for the cape's stall, and the collector shoots the rest.
 */
export function redsCall(reds: number): string {
  if (reds >= ONE_EACH_FROM) {
    return ONE_EACH;
  }
  return reds === DEFENDER_ONLY ? "1" : "0";
}

/**
 * Returns how many reds the player shoots before the cape, from the collector's call. "1 each" means 1 for the defender
 * and 1 for the 2nd attacker, while a number like "2" is for the defender alone. Returns 0 before the call.
 */
export function redsCalledFor(p: PlayerApi, seat: "defender" | "2nd attacker"): number {
  const text = lastChat(p, /^(\d|1 each)$/, { role: "collector" })?.text;
  if (text === undefined) {
    return 0;
  }
  if (text === ONE_EACH) {
    return 1;
  }
  return seat === "defender" ? Number(text) : 0;
}

/**
 * Returns how many reds the collector shoots before the cape: all but the one for the stall and the teammates' shots.
 */
export function collectorRedShots(reds: number): number {
  const call = redsCall(reds);
  const teammates = call === ONE_EACH ? 2 : Number(call);
  return Math.max(0, reds - 1 - teammates);
}

/** Tells the team how many reds the collector loads, e.g. "5r". */
export function callReds(c: PlayerApi): void {
  c.chat(`${Math.min(c.me.count("red-egg"), HOPPER_CAP)}r`);
}
