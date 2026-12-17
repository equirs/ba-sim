import { teammateScript, tile, type PlayerApi } from "ba-sim";
import { combatCleared, fightCombatNpcs, inSpawnSight, shootDuringStall, takeArrows } from "ba-sim/strats";
import { WEST_CANNON, WEST_LAUNCHER } from "ba-sim/tiles";

const WEST_RUN = tile(17, 31);
// out of the healers' sight, beside the ranger spawn
const RANGER_WAIT = tile(16, 44);
const LAST_COMBAT_SPAWN = 42.0;

function rangersDone(a: PlayerApi): boolean {
  return a.time >= LAST_COMBAT_SPAWN && !a.game.combatNpcs.some(({ kind, dying }) => kind === "ranger" && !dying);
}

/**
 * Kills rangers from out of the healer spawn's sight, which it never enters while healers are still to spawn (user), then cleans up any fighter or ranger left, since one alive holds up the
 * wave end. Then it runs up the west side to the cannon and shoots during the stall.
 */
export default teammateScript({
  id: "w10-reg-2a",
  name: "W10 Reg 2a",
  role: "attacker",
  waves: [10],
  *run(a) {
    a.keepCalling();
    yield* takeArrows(a, WEST_RUN);
    yield* a.waitUntil(() => a.me.destination === null);
    yield* a.walkTo(RANGER_WAIT);
    yield* fightCombatNpcs(a, { prefer: "ranger", offLimits: inSpawnSight, done: () => rangersDone(a) });
    yield* fightCombatNpcs(a, { chase: true, offLimits: inSpawnSight, done: () => combatCleared(a) });
    yield* a.walkTo(WEST_CANNON);
    yield* a.send(a.clicks.openLauncher(WEST_LAUNCHER));
    yield* shootDuringStall(a, WEST_LAUNCHER);
    // anything spawned late still has to die for the wave to end
    yield* fightCombatNpcs(a, { chase: true, offLimits: inSpawnSight });
  },
});
