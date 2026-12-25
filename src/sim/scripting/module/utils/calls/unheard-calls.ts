import type {
  AttackerApi,
  AttackStyle,
  CollectorApi,
  EggItem,
  HealerApi,
  PoisonFood,
  ScriptSteps,
} from "../../core/api";
import { GUESS_ORDER } from "./call-guess";

export const POISON_FOODS: readonly PoisonFood[] = ["poisoned-tofu", "poisoned-worms", "poisoned-meat"];
// reds need no converting, and greens one round less than blues
const EGGS_BY_WORTH: readonly EggItem[] = ["red-egg", "green-egg", "blue-egg"];
// how long a player waits for a call before trying items
const SILENT_TICKS = 5;

/**
 * Returns the poison the healer player feeds now: the heard call, or a guess once the defender has stayed silent a few
 * ticks after a call change. A guess is the food the player holds most of that the call can still be. Null while they
 * wait for the call, which they do with none of those foods left, since a restock needs the call.
 *
 * @example
 * ```ts
 * const food = poisonToFeed(h);
 * yield* food === null ? h.wait() : h.send(h.clicks.feed(1, food));
 * ```
 *
 * @category Guessing calls
 */
export function poisonToFeed(h: HealerApi): PoisonFood | null {
  if (h.heard !== null) {
    return h.heard;
  }
  const held = stillPossible(h, POISON_FOODS).filter((food) => h.me.count(food) > 0);
  const [guess] = held.sort((a, b) => h.me.count(b) - h.me.count(a));
  return guess ?? null;
}

/**
 * Waits until the healer player hears a call or has a guess at it, and returns it (see {@link poisonToFeed}).
 *
 * @category Guessing calls
 */
export function* hearOrGuessPoison(h: HealerApi): ScriptSteps<PoisonFood> {
  yield* h.waitUntil(() => poisonToFeed(h) !== null);
  return poisonToFeed(h)!;
}

/**
 * Returns the eggs the collector can try to pick up now, best first: the heard call, or the colors it can still be once
 * the attackers have stayed silent a few ticks after a call change. A wrong egg explodes for 5 damage.
 *
 * @category Guessing calls
 */
export function eggsToTry(c: CollectorApi): readonly EggItem[] {
  return c.heard !== null ? [c.heard] : stillPossible(c, EGGS_BY_WORTH);
}

/**
 * Returns the style the attacker attacks in now: the heard call, or a guess once the collector has stayed silent a few
 * ticks after a call change. A wrong guess deals no damage and recoils on the attacker. Null while they wait for the
 * call.
 *
 * @category Guessing calls
 */
export function styleToTry(a: AttackerApi): AttackStyle | null {
  return a.heard ?? stillPossible(a, GUESS_ORDER)[0] ?? null;
}

function stillPossible<Call extends PoisonFood | EggItem | AttackStyle>(
  { unheardCall }: HealerApi | CollectorApi | AttackerApi,
  calls: readonly Call[],
): Call[] {
  if (unheardCall === null) {
    return [];
  }
  const left = calls.filter((call) => !unheardCall.ruledOut.includes(call));
  // one ruled out besides the last call leaves no doubt
  return left.length === 1 || unheardCall.ticks >= SILENT_TICKS ? left : [];
}
