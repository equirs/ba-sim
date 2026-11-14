import type { PlayerApi, RunnerView, ScriptSteps } from "../core/api";

const SPAWN_INTERVAL = 10;
// a dying runner dies once it has stood still this long
const RUNNER_DEATH_STILL_TICKS = 3;

const TICK = 0.6;

/**
 * Returns a tick's wave time as players type it in friends chat, whole seconds without the ".0".
 *
 * @example
 * ```ts
 * // "66" for tick 110, "62.4" for tick 104
 * d.chat(typedTime(110));
 * ```
 */
export function typedTime(tick: number): string {
  const tenths = Math.round(tick * TICK * 10);
  return tenths % 10 === 0 ? `${tenths / 10}` : (tenths / 10).toFixed(1);
}

/** Returns how many of the wave's healers have spawned so far, dead ones included. */
export function healersOut(m: PlayerApi): number {
  return m.game.healersKilled + m.game.healers.filter((healer) => !healer.dying).length;
}

/** Returns whether a spawn check still has penance to bring out. */
export function penanceLeftToSpawn(m: PlayerApi): boolean {
  const runners = m.game.runners.filter((runner) => !runner.dying).length;
  return healersOut(m) < m.game.healersTotal || runners < m.game.runnersLeft;
}

/**
 * Waits, from a spawn check's tick, for the check that brings out the healer. One spawns late while too many are alive.
 */
export function* waitForHealerOut(m: PlayerApi, healer: number): ScriptSteps {
  while (healersOut(m) < healer) {
    yield* m.wait(SPAWN_INTERVAL);
  }
}

function healersDieNextTick(m: PlayerApi): boolean {
  const next = m.game.tick + 1;
  return m.game.healers
    .filter((healer) => !healer.dying)
    .every((healer) => {
      const poisoned = healer.poisonDamage > 0 && healer.nextPoisonHit === next;
      return healer.hitpoints - (poisoned ? healer.poisonDamage : 0) - healer.eggDamageNextTick <= 0;
    });
}

/** Returns whether the runners left are all dying and go down next tick. */
export function dyingRunnersDieNextTick(m: PlayerApi): boolean {
  const dieNextTick = ({ dying, ticksStandingStill }: RunnerView) =>
    dying && ticksStandingStill + 1 >= RUNNER_DEATH_STILL_TICKS;
  return m.game.runnersLeft === 0 && m.game.runners.every(dieNextTick);
}

/**
 * Forces the wave end check with stacked interfaces until the last penance dies, so it runs on that tick. These don't hold
 * the call. A check can't wait while penance are left to spawn, since it spawns them too.
 */
export function* holdWaveEndCheck(
  m: PlayerApi,
  firstCheck: number,
  runnersDieNextTick: (m: PlayerApi) => boolean = dyingRunnersDieNextTick,
): ScriptSteps {
  let check = firstCheck;
  while (m.game.healersKilled < m.game.healersTotal || m.game.runners.length > 0 || m.game.runnersLeft > 0) {
    if (m.game.tick < check - 1) {
      yield* m.wait();
      continue;
    }
    if (penanceLeftToSpawn(m) || (runnersDieNextTick(m) && healersDieNextTick(m))) {
      check += SPAWN_INTERVAL;
      yield* m.wait();
    } else {
      check++;
      yield* m.stall("stacked-interface");
    }
  }
}
