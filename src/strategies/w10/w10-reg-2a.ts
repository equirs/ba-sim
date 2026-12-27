import { attackerScript, tile, type AttackerApi } from "ba-sim";
import { fightCombatNpcs, fightWest, inSpawnSight, tagSixFirst } from "ba-sim/utils/attacker";
import { shootDuringStall, WEST_SIDE_CANNON, shootLeftovers } from "ba-sim/utils/cannon";
import { TEN_RUN_UP } from "ba-sim/utils/movement";
import { combatCleared } from "ba-sim/utils/penance";
import { WEST_CANNON, WEST_LAUNCHER } from "ba-sim/tiles";

// beside the ranger spawn, out of healer los
const RANGER_WAIT = tile(16, 45);

/**
 * Kill rangers, stay out of healer spawn los until all healers are out. Clean up anything left, run down the west side
 * to the cannon, shoot during the stall.
 */
export default attackerScript({
  id: "w10-reg-2a",
  name: "Reg 2a",
  role: "attacker",
  waves: [10],
  formats: ["DuoAtt"],
  *run(a) {
    a.keepCalling();
    // stand beside main in first call, same as the X strats
    const fight = { kind: "ranger", home: RANGER_WAIT, specs: [], runUp: TEN_RUN_UP, offLimits: inSpawnSight } as const;
    yield* fightWest(a, { ...fight, ...tagSixFirst(a, "ranger") }, { done: () => rangersDone(a) });
    yield* fightCombatNpcs(a, { chase: true, offLimits: inSpawnSight, done: () => combatCleared(a) });
    yield* a.walkTo(WEST_CANNON);
    yield* a.send(a.clicks.openLauncher(WEST_LAUNCHER));
    yield* shootDuringStall(a, WEST_LAUNCHER);
    yield* fightCombatNpcs(a, { chase: true, offLimits: inSpawnSight });
    yield* shootLeftovers(a, WEST_SIDE_CANNON);
  },
});

const LAST_COMBAT_SPAWN = 42.0;

function rangersDone(a: AttackerApi): boolean {
  return a.time >= LAST_COMBAT_SPAWN && !a.game.combatNpcs.some(({ kind, dying }) => kind === "ranger" && !dying);
}
