import type { PlayerApi } from "../../core/api";
import { heardChat, lastChat } from "./chat-calls";

const LATE_RUNNER = "late runner";
const ESCAPE_CALL = "raa";
// a runner called as escaping has spawned again this long after
export const RESPAWNED_TICKS = 67;

/**
 * Calls "late runner" when a reserve runner won't come out by the wave's expected spawn check, due to a spawned runner
 * dying late. The main uses this to let spawn checks run after caping. Returns whether it called.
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

/** Returns whether the defender has called "raa" for an escaping runner since the tick. */
export function escapeCalledSince(p: PlayerApi, tick: number): boolean {
  const called = lastChat(p, ESCAPE_CALL, { role: "defender" });
  return called !== undefined && called.tick >= tick;
}

/** Returns whether a runner is alive out of view that the defender called, as late or as escaping. */
export function calledRunnerUnseen(p: PlayerApi): boolean {
  const seen = p.game.runners.filter(({ deathCounted }) => !deathCounted).length;
  const called = lateRunnerLeft(p) || escapeCalledSince(p, p.game.tick - RESPAWNED_TICKS);
  return called && seen < p.game.runnersLeft;
}
