import { attackerScript, tile, type CombatNpcView } from "ba-sim";
import { bowFor, clawsBefore, fightCombatNpcs, takeArrows, type FightPlan } from "ba-sim/utils/attacker";
import { runUpWest } from "ba-sim/utils/movement";
import { spawnedFrom } from "ba-sim/utils/penance";
import { RUN_UP_WEST_START } from "ba-sim/tiles";

// a tile south of the main's, so players can tell the attackers apart
const WEST_OF_RANGER_SPAWN = tile(16, 45);
const CALL_CHANGE = 30.6;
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
    yield* runUpWest(a, WEST_OF_RANGER_SPAWN);
    const plan: FightPlan = {
      prefer: "ranger",
      loadout: (npc) => (specced(npc) ? "claws" : bowFor(a, npc)),
      spec: specced,
      specFirst: true,
      ready: clawsBefore(a, SPECCED_SPAWNS),
      home: WEST_OF_RANGER_SPAWN,
      // back to the spot between bow attacks, so the attackers never pull healers west
      kiteTo: WEST_OF_RANGER_SPAWN,
    };
    // only what's in bow range during the first call, so the 2a stays west
    yield* fightCombatNpcs(a, { ...plan, chase: false, done: () => a.time >= CALL_CHANGE });
    yield* fightCombatNpcs(a, plan);
  },
});
