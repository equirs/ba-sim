import type { PlayerApi, ScriptSteps } from "../../core/api";
import { waveTick } from "../../core/time";
import { lobbyWalk } from "./lobby-walk";
import { combatCleared } from "../penance/combat-npcs";
import { dyingRunnersDieWithin } from "./wave-end";

// the ticks ahead of a spawn check a lobby walk goes out
const LOBBY_WALK_LEAD = 3;

// whether the next spawn check can end the wave: nothing left to spawn, every fighter and ranger dying in view, and the
// runners in view dying by then
function canEndOnNextCheck(m: PlayerApi): boolean {
  const ticks = m.game.nextSpawnCheck - m.game.tick;
  const spawnsLeft = m.game.runnersToSpawn + m.game.healersToSpawn + m.game.combatNpcsToSpawn;
  return spawnsLeft === 0 && combatCleared(m) && dyingRunnersDieWithin(m, ticks);
}

/**
 * How {@link endWithLobbyWalk} picks the checks to walk ahead of.
 *
 * @category Holding the wave end check
 */
export interface LobbyWalkPlan {
  /** The check the strat ends the wave on, e.g. 36.0, which gets the walk even with penance in view still up. */
  readonly plannedEnd?: number;
  /** Returns whether the main holds the check (e.g. for a called force), which skips the walk, as it closes interfaces. */
  readonly holds?: () => boolean;
}

/**
 * Runs the steps (e.g. a fight that never ends), and walks a few ticks ahead of each spawn check that can end the wave.
 * The walk then carries into the next wave's lobby. For waves that end on a spawn check with nothing to force. The walk
 * takes a tick the steps leave free, and they wait out the check after it, so none of their clicks cut it short.
 * Returns when the steps do.
 *
 * @example
 * ```ts
 * yield* endWithLobbyWalk(d, fightCombatNpcs(d, { prefer: "fighter" }));
 * ```
 *
 * @category Holding the wave end check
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
    const check = m.game.nextSpawnCheck;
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
