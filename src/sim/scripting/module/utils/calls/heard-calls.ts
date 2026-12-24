import type { AttackerApi, AttackStyle, EggItem, PlayerApi, ScriptSteps } from "../../core/api";
import { lastChat } from "./chat-calls";

const EGGS: readonly EggItem[] = ["red-egg", "green-egg", "blue-egg"];

/**
 * Returns a reader of the style last heard, which keeps it through the blank after a call change, starting from the
 * style given.
 */
export function lastHeardStyle(a: AttackerApi, first: AttackStyle): () => AttackStyle {
  let last = first;
  return () => (last = a.heard ?? last);
}

/**
 * Returns the reader given, or else one of the last heard style, after waiting for the first.
 *
 * @category Horn calls
 */
export function* styleReader(a: AttackerApi, given?: () => AttackStyle): ScriptSteps<() => AttackStyle> {
  if (given !== undefined) {
    return given;
  }
  return lastHeardStyle(a, yield* a.hearCall());
}

/**
 * Waits for the first call and returns the egg the attacker tells the collector.
 *
 * @category Horn calls
 */
export function* waitForEggToTell(a: AttackerApi): ScriptSteps<EggItem> {
  yield* a.waitUntil(() => a.toTell !== null);
  return a.toTell!;
}

/**
 * Returns the egg the collector last typed in friends chat as its first letter (e.g. "R" for red), the team's custom
 * for the roles that don't hear eggs, or null before they type one.
 */
export function chattedEgg(p: PlayerApi): EggItem | null {
  const typed = lastChat(p, /^.$/, { role: "collector", channel: "friends" });
  return EGGS.find((egg) => egg.charAt(0) === typed?.text.toLowerCase()) ?? null;
}

/**
 * Waits until the collector types the egg in friends chat, and returns it.
 *
 * @category Chat calls
 */
export function* waitForChattedEgg(p: PlayerApi): ScriptSteps<EggItem> {
  yield* p.waitUntil(() => chattedEgg(p) !== null);
  return chattedEgg(p)!;
}
