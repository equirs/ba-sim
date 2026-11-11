import { teammateScript, tile, type PlayerApi } from "ba-sim";
import { attackCombatNpcs, shootDuringStall, takeArrows } from "ba-sim/strats";
import { EAST_LAUNCHER, FIGHTER_CAVE, HIDDEN_RUN } from "ba-sim/tiles";

// in range of the rangers' spawn, for the wave's last ranger at 42.0
const LAST_RANGER_TILE = tile(26, 40);
const LEAVE_THE_CAVE = 39.0;
const LAST_SPAWN = 42.0;

function nothingLeftToKill(a: PlayerApi): boolean {
  return a.time >= LAST_SPAWN && a.game.combatNpcs.every(({ dying }) => dying);
}

/** Focuses rangers while the main is around, kills the 42s ranger, then runs to the east cannon to shoot during the cape. */
export default teammateScript({
  id: "w6-57s-second-attacker",
  name: "57s 2nd attacker",
  role: "attacker",
  waves: [6],
  *run(a) {
    a.keepCalling();
    yield* takeArrows(a);
    yield* a.walkTo(HIDDEN_RUN);
    yield* a.walkTo(FIGHTER_CAVE);
    yield* attackCombatNpcs(a, { prefer: "ranger", done: () => a.time >= LEAVE_THE_CAVE });
    yield* a.walkTo(LAST_RANGER_TILE);
    yield* attackCombatNpcs(a, { prefer: "ranger", chase: true, done: () => nothingLeftToKill(a) });
    yield* a.send(a.clicks.openLauncher(EAST_LAUNCHER));
    yield* shootDuringStall(a, EAST_LAUNCHER);
    // anything spawned late still has to die for the wave to end
    yield* attackCombatNpcs(a, { chase: true });
  },
});
