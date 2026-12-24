import type { PlayerApi } from "../../core/api";
import { heardChat } from "./chat-calls";

const LATE_RUNNER = "late runner";

/**
 * Calls "late runner" when a reserve runner won't come out on the next spawn check, since no runner is dying to make
 * room for it. The main then lets the spawn checks run after its cape. Returns whether it called.
 *
 * @category Late runners
 */
export function callLateRunner(d: PlayerApi): boolean {
  const late = d.game.runnersToSpawn > 0 && !d.game.runners.some(({ dying }) => dying);
  if (late) {
    d.chat(LATE_RUNNER);
  }
  return late;
}

/**
 * Returns whether a teammate called a late runner that isn't dead yet.
 *
 * @category Late runners
 */
export function lateRunnerLeft(p: PlayerApi): boolean {
  return p.game.runnersLeft > 0 && heardChat(p, LATE_RUNNER);
}
