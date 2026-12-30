import type { PlayerApi, ScriptSteps } from "../../core/api";
import { heardChat } from "../calls/chat-calls";
import { regenOn } from "../penance/poison";

// what a player calls once a healer heals a runner, so the main forces the wave end check until its late death
const FORCE = "force";
/** The note of a "force" call for a healed runner. */
export const FORCE_NOTE = "called force for a healed runner";

/**
 * Runs the steps, then waits for the runners to die. Calls "force" in chat the first time the player sees a healer's
 * spray heal a runner. A runner was healed if it has more hitpoints than last tick's, after regeneration and the eggs that
 * landed.
 *
 * @category Narnias and runner heals
 */
export function* callForceOnRunnerHeal<T>(p: PlayerApi, steps: ScriptSteps<T>): ScriptSteps<T> {
  let called = false;
  let last = new Map<number, number>();
  const watch = () => {
    const expected = last;
    last = new Map(p.game.runners.map(({ id, hitpoints, eggHits }) => [id, hitpoints - landedDamage(p, eggHits)]));
    const healed = p.game.runners.some((runner) => {
      const before = expected.get(runner.id);
      return before !== undefined && runner.hitpoints > before - regenOn(runner, p.game.tick);
    });
    if (!called && healed) {
      called = true;
      p.note(FORCE_NOTE);
      p.chat(FORCE);
    }
  };
  let next = steps.next();
  while (next.done !== true) {
    watch();
    next = steps.next(yield next.value);
  }
  while (!called && p.game.runnersLeft > 0) {
    watch();
    yield* p.wait();
  }
  return next.value;
}

// the damage of the eggs that land on the next tick
function landedDamage(p: PlayerApi, hits: readonly { readonly landsOn: number; readonly damage: number }[]): number {
  return hits.filter(({ landsOn }) => landsOn === p.game.tick + 1).reduce((sum, { damage }) => sum + damage, 0);
}

/**
 * Returns whether a teammate called "force" in chat.
 *
 * @category Narnias and runner heals
 */
export function forceCalled(p: PlayerApi): boolean {
  return heardChat(p, FORCE);
}
