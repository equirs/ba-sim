import { teammateScript, tile, type PlayerApi } from "ba-sim";
import {
  combatCleared,
  fightCombatNpcs,
  inSpawnSight,
  runUpWest,
  shootDuringStall,
  tagSpawnFirst,
  takeArrows,
  TEN_RUN_UP,
} from "ba-sim/strats";
import { WEST_CANNON, WEST_LAUNCHER } from "ba-sim/tiles";

// out of the healers' sight, beside the ranger spawn
const RANGER_WAIT = tile(16, 44);
// the 6s ranger, which the 2a clicks to tag at 9.0 so it doesn't wander off to a teammate (user)
const SIX_RANGER = { kind: "ranger", spawn: 6.0, at: 9.0 } as const;
const LAST_COMBAT_SPAWN = 42.0;

function rangersDone(a: PlayerApi): boolean {
  return a.time >= LAST_COMBAT_SPAWN && !a.game.combatNpcs.some(({ kind, dying }) => kind === "ranger" && !dying);
}

/**
 * Kills rangers from out of the healer spawn's sight, which it never enters while healers are still to spawn (user).
 * Then it cleans up any fighter or ranger left, since one alive holds up the wave end, runs up the west side to the
 * cannon and shoots during the stall.
 */
export default teammateScript({
  id: "w10-reg-2a",
  name: "W10 Reg 2a",
  role: "attacker",
  waves: [10],
  *run(a) {
    a.keepCalling();
    yield* takeArrows(a, TEN_RUN_UP.start);
    // fights from the walk north on, so the 6s ranger's tag goes out at 9.0
    yield* runUpWest(a, RANGER_WAIT, TEN_RUN_UP);
    const plan = {
      prefer: "ranger",
      home: RANGER_WAIT,
      offLimits: inSpawnSight,
      ...tagSpawnFirst(a, SIX_RANGER),
    } as const;
    yield* fightCombatNpcs(a, { ...plan, done: () => rangersDone(a) });
    yield* fightCombatNpcs(a, { chase: true, offLimits: inSpawnSight, done: () => combatCleared(a) });
    yield* a.walkTo(WEST_CANNON);
    yield* a.send(a.clicks.openLauncher(WEST_LAUNCHER));
    yield* shootDuringStall(a, WEST_LAUNCHER);
    // anything spawned late still has to die for the wave to end
    yield* fightCombatNpcs(a, { chase: true, offLimits: inSpawnSight });
  },
});
