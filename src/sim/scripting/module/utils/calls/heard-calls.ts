import type { AttackerApi, AttackStyle, EggItem, PlayerApi, ScriptSteps } from "../../core/api";
import { lastChat } from "./chat-calls";
import { styleToTry } from "./unheard-calls";

const EGGS: readonly EggItem[] = ["red-egg", "green-egg", "blue-egg"];

/**
 * Returns the reader given, or else one of the style heard or guessed (see {@link styleToTry}), after waiting for the
 * first. It keeps the last style through the blank after a call change.
 *
 * @category Horn calls
 */
export function* styleReader(a: AttackerApi, given?: () => AttackStyle): ScriptSteps<() => AttackStyle> {
  if (given !== undefined) {
    return given;
  }
  yield* a.waitUntil(() => styleToTry(a) !== null);
  let last = styleToTry(a)!;
  return () => (last = styleToTry(a) ?? last);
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
