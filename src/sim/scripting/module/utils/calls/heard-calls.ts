import type { AttackStyle, ItemKind, PlayerApi, ScriptSteps } from "../../core/api";
import { lastChat } from "./chat-calls";

/**
 * An egg the attackers call for the collector.
 *
 * @category Horn calls
 */
export type CalledEgg = Extract<ItemKind, "red-egg" | "green-egg" | "blue-egg">;

const STYLES: readonly AttackStyle[] = ["controlled", "accurate", "aggressive", "defensive"];
const EGGS: readonly CalledEgg[] = ["red-egg", "green-egg", "blue-egg"];

/**
 * Returns the style the collector told by horn since the call change, or null until they tell it.
 *
 * @category Horn calls
 */
export function heardStyle(a: PlayerApi): AttackStyle | null {
  return STYLES.find((style) => style === a.heard) ?? null;
}

/**
 * Waits until the collector tells a style, and returns it.
 *
 * @category Horn calls
 */
export function* hearStyle(a: PlayerApi): ScriptSteps<AttackStyle> {
  yield* a.waitUntil(() => heardStyle(a) !== null);
  return heardStyle(a)!;
}

/**
 * Returns a reader of the style last heard, which keeps it through the blank after a call change, starting from the
 * style given.
 */
export function lastHeardStyle(a: PlayerApi, first: AttackStyle): () => AttackStyle {
  let last = first;
  return () => (last = heardStyle(a) ?? last);
}

/**
 * Returns the reader given, or else one of the last heard style, after waiting for the first.
 *
 * @category Horn calls
 */
export function* styleReader(a: PlayerApi, given?: () => AttackStyle): ScriptSteps<() => AttackStyle> {
  if (given !== undefined) {
    return given;
  }
  return lastHeardStyle(a, yield* hearStyle(a));
}

/** Returns the egg the attacker tells the collector, which their interface shows, or null before the first call. */
export function eggToTell(a: PlayerApi): CalledEgg | null {
  return EGGS.find((egg) => egg === a.toTell) ?? null;
}

/**
 * Waits for the first call and returns the egg the attacker tells the collector.
 *
 * @category Horn calls
 */
export function* waitForEggToTell(a: PlayerApi): ScriptSteps<CalledEgg> {
  yield* a.waitUntil(() => eggToTell(a) !== null);
  return eggToTell(a)!;
}

/**
 * Returns the egg an attacker told the collector by horn since the call change, or null until one tells it.
 *
 * @category Horn calls
 */
export function heardEgg(c: PlayerApi): CalledEgg | null {
  return EGGS.find((egg) => egg === c.heard) ?? null;
}

/**
 * Waits until an attacker tells the collector an egg, and returns it.
 *
 * @category Horn calls
 */
export function* hearEgg(c: PlayerApi): ScriptSteps<CalledEgg> {
  yield* c.waitUntil(() => heardEgg(c) !== null);
  return heardEgg(c)!;
}

/**
 * Returns the egg the collector last typed in friends chat as its first letter (e.g. "R" for red), the team's custom
 * for the roles that don't hear eggs, or null before they type one.
 */
export function chattedEgg(p: PlayerApi): CalledEgg | null {
  const typed = lastChat(p, /^.$/, { role: "collector", channel: "friends" });
  return EGGS.find((egg) => egg.charAt(0) === typed?.text.toLowerCase()) ?? null;
}

/**
 * Waits until the collector types the egg in friends chat, and returns it.
 *
 * @category Chat calls
 */
export function* waitForChattedEgg(p: PlayerApi): ScriptSteps<CalledEgg> {
  yield* p.waitUntil(() => chattedEgg(p) !== null);
  return chattedEgg(p)!;
}
