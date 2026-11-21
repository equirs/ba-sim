import type { ScriptSteps } from "../core/api";

/**
 * Runs the steps, calling the check before each tick's commands go out, e.g. to type a call in chat the first tick it
 * applies, whatever the steps are doing.
 *
 * @example
 * ```ts
 * let called = false;
 * yield* eachTick(() => {
 *   if (!called && d.game.runnersLeft === 0) {
 *     d.chat("done");
 *     called = true;
 *   }
 * }, d.walkTo(tile(30, 30)));
 * ```
 */
export function* eachTick<T>(check: () => void, steps: ScriptSteps<T>): ScriptSteps<T> {
  let next = steps.next();
  while (next.done !== true) {
    check();
    next = steps.next(yield next.value);
  }
  return next.value;
}
