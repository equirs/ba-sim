import type { PlayerApi, ScriptSteps } from "../../core/api";
import { waveTick } from "../../core/time";
import { lobbyWalk } from "./lobby-walk";
import { combatCleared } from "../penance/combat-npcs";
import { dyingRunnersDieWithin } from "./wave-end";

// how many ticks before a spawn check to click the lobby walk
const LOBBY_WALK_LEAD = 3;

// whether the next spawn check can end the wave, with nothing left to spawn, every fighter and ranger dying in view,
// and the runners in view dying by then
function canEndOnNextCheck(m: PlayerApi): boolean {
  const ticks = m.game.nextSpawnCheckTick - m.game.tick;
  const spawnsLeft = m.game.runnersToSpawn + m.game.healersToSpawn + m.game.combatNpcsToSpawn;
  return spawnsLeft === 0 && combatCleared(m) && dyingRunnersDieWithin(m, ticks);
}

/**
 * Which checks {@link endWithLobbyWalk} walks before.
 *
 * @category Forcing
 */
export interface LobbyWalkPlan {
  /**
   * The time of the check that the strat ends the wave on, e.g. 36.0. The player walks before it even if penance in
   * view are still alive.
   */
  readonly plannedEnd?: number;
  /**
   * Returns whether the main is holding the check, e.g. for a called force. This skips the walk, since walking closes
   * interfaces.
   */
  readonly holds?: () => boolean;
}

/**
 * Runs the steps, e.g. a fight that never ends, and walks a few ticks before each spawn check that can end the wave, so
 * the walk carries on in the next wave's lobby. This is for waves that end on a spawn check with nothing to force. The
 * walk waits for a tick when the steps send no clicks. The steps then pause until after the check so they don't
 * interrupt it. Returns when the steps do.
 *
 * @example
 * ```ts
 * yield* endWithLobbyWalk(a, fightCombatNpcs(a, { prefer: "fighter" }));
 * ```
 *
 * @category Forcing
 */
export function* endWithLobbyWalk(
  m: PlayerApi,
  steps: ScriptSteps<unknown>,
  { plannedEnd, holds = () => false }: LobbyWalkPlan = {},
): ScriptSteps {
  const planned = (check: number) => plannedEnd !== undefined && check >= waveTick(plannedEnd) && combatCleared(m);
  let walkedFor = -1;
  let next = steps.next();
  while (next.done !== true) {
    const check = m.game.nextSpawnCheckTick;
    const ahead = check - m.game.tick;
    const free = next.value.length === 0 && m.me.interfacesUp === 0 && walkedFor !== check && !holds();
    if (free && ahead >= 1 && ahead <= LOBBY_WALK_LEAD && (planned(check) || canEndOnNextCheck(m))) {
      walkedFor = check;
      yield* m.send(lobbyWalk(m, ahead + 1));
      yield* m.waitUntil(() => m.game.tick >= check, Infinity);
      next = steps.next();
    } else {
      next = steps.next(yield next.value);
    }
  }
}
