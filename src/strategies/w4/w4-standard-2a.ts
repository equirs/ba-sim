import { attackerScript, type CombatNpcView } from "ba-sim";
import { bowFor, clawsBefore, fightCombatNpcs, takeArrows, type FightPlan } from "ba-sim/utils/attacker";
import { runUpWest } from "ba-sim/utils/movement";
import { spawnedFrom } from "ba-sim/utils/penance";
import { RUN_UP_WEST_START, SECOND_FAR_WEST } from "ba-sim/tiles";
import { FIRST_CALL_CHANGE } from "ba-sim/mechanics";

// the rangers the 2a claw specs spawn from then, the 30s and 36s
const SPECCED_SPAWNS = [30.0, 36.0];

const specced = (npc: CombatNpcView) => npc.kind === "ranger" && spawnedFrom(npc, SPECCED_SPAWNS[0]!);

/**
 * Takes arrows and kills rangers from the far west, out of the healer spawn's sight, helping with fighters. Claw specs
 * the 30s and 36s rangers.
 */
export default attackerScript({
  id: "w4-standard-2a",
  name: "Standard 2a",
  role: "attacker",
  waves: [4],
  formats: ["DuoAtt"],
  *run(a) {
    a.keepCalling();
    yield* takeArrows(a, RUN_UP_WEST_START);
    yield* runUpWest(a, SECOND_FAR_WEST);
    const plan: FightPlan = {
      prefer: "ranger",
      loadout: (npc) => (specced(npc) ? "claws" : bowFor(a, npc)),
      spec: specced,
      specFirst: true,
      ready: clawsBefore(a, SPECCED_SPAWNS),
      home: SECOND_FAR_WEST,
      // back to the spot between bow attacks, so the attackers never pull healers west
      kiteTo: SECOND_FAR_WEST,
    };
    // only what's in bow range during the first call, so the 2a stays west
    yield* fightCombatNpcs(a, { ...plan, chase: false, done: () => a.time >= FIRST_CALL_CHANGE });
    yield* fightCombatNpcs(a, plan);
  },
});
