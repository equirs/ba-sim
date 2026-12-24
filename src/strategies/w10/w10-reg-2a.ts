import { attackerScript, tile, type AttackerApi } from "ba-sim";
import { fightCombatNpcs, fightWest, inSpawnSight, tagSpawnFirst } from "ba-sim/utils/attacker";
import { shootDuringStall, WEST_SIDE_CANNON, shootLeftovers } from "ba-sim/utils/cannon";
import { TEN_RUN_UP } from "ba-sim/utils/movement";
import { combatCleared } from "ba-sim/utils/penance";
import { WEST_CANNON, WEST_LAUNCHER } from "ba-sim/tiles";

// out of the healers' sight, beside the ranger spawn
const RANGER_WAIT = tile(16, 45);
// the 6s ranger, which the 2a clicks to tag at 9.0 so it doesn't wander off to a teammate
const SIX_RANGER = { kind: "ranger", spawn: 6.0, at: 9.0 } as const;
const LAST_COMBAT_SPAWN = 42.0;

function rangersDone(a: AttackerApi): boolean {
  return a.time >= LAST_COMBAT_SPAWN && !a.game.combatNpcs.some(({ kind, dying }) => kind === "ranger" && !dying);
}

/**
 * Kills rangers from out of the healer spawn's sight, which it never enters while healers are still to spawn. Then it
 * cleans up any fighter or ranger left, since one alive holds up the wave end, runs up the west side to the cannon and
 * shoots during the stall.
 */
export default attackerScript({
  id: "w10-reg-2a",
  name: "Reg 2a",
  role: "attacker",
  waves: [10],
  formats: ["DuoAtt"],
  *run(a) {
    a.keepCalling();
    // settles on its tile in the first call like the X 2as, beside the main
    const fight = { kind: "ranger", home: RANGER_WAIT, specs: [], runUp: TEN_RUN_UP, offLimits: inSpawnSight } as const;
    yield* fightWest(a, { ...fight, ...tagSpawnFirst(a, SIX_RANGER) }, { done: () => rangersDone(a) });
    yield* fightCombatNpcs(a, { chase: true, offLimits: inSpawnSight, done: () => combatCleared(a) });
    yield* a.walkTo(WEST_CANNON);
    yield* a.send(a.clicks.openLauncher(WEST_LAUNCHER));
    yield* shootDuringStall(a, WEST_LAUNCHER);
    // anything spawned late still has to die for the wave to end
    yield* fightCombatNpcs(a, { chase: true, offLimits: inSpawnSight });
    yield* shootLeftovers(a, WEST_SIDE_CANNON);
  },
});
