import type { ScriptSteps } from "../../core/api";

/**
 * Runs the `steps`, calling `check` before each tick's commands go out, e.g. to type a call in chat the first tick it
 * applies, regardless of where the steps are.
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
 *
 * @category Running steps
 */
export function* eachTick<T>(check: () => void, steps: ScriptSteps<T>): ScriptSteps<T> {
  let next = steps.next();
  while (next.done !== true) {
    check();
    next = steps.next(yield next.value);
  }
  return next.value;
}

/**
 * Runs the `steps` until the `check` passes before a tick's commands, and returns whether it stopped them.
 *
 * @category Running steps
 */
export function* stopWhen<T>(stop: () => boolean, steps: ScriptSteps<T>): ScriptSteps<boolean> {
  let next = steps.next();
  while (next.done !== true) {
    if (stop()) {
      return true;
    }
    next = steps.next(yield next.value);
  }
  return false;
}
