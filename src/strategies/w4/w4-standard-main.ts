import { attackerScript, type CombatNpcView, type AttackerApi } from "ba-sim";
import { bowFor, clawsBefore, fightCombatNpcs, SpecLures, takeArrows, type FightPlan } from "ba-sim/utils/attacker";
import { heardChat } from "ba-sim/utils/calls";
import { runUpWest } from "ba-sim/utils/movement";
import { spawnedFrom } from "ba-sim/utils/penance";
import { endWithLobbyWalk } from "ba-sim/utils/wave-end";
import { BY_THE_FIGHTER_SPAWN, MAIN_FAR_WEST, RUN_UP_WEST_START } from "ba-sim/tiles";
import { FIRST_CALL_CHANGE } from "ba-sim/mechanics";

// last healer spawn, last call change right after
const LAST_HEALER_SPAWN = 30.0;
const SPECCED_SPAWNS = [30.0, 36.0];

const specced = (npc: CombatNpcView) => npc.kind === "fighter" && spawnedFrom(npc, SPECCED_SPAWNS[0]!);

/**
 * Grab arrows, kill fighters from far west. Claw spec 30s and 36s fighters.
 * If healer calls "sh", move beside the fighter spawn and mind shield at 30.0. Otherwise lure the 30s fighter in with a
 * bow tag.
 */
export default attackerScript({
  id: "w4-standard-main",
  name: "Standard main",
  role: "attacker",
  waves: [4],
  formats: ["DuoAtt"],
  *run(m) {
    m.keepCalling();
    yield* takeArrows(m, RUN_UP_WEST_START);
    yield* runUpWest(m, MAIN_FAR_WEST);
    const plan: FightPlan = {
      prefer: "fighter",
      loadout: (npc) => (specced(npc) ? "claws" : bowFor(m, npc)),
      spec: specced,
      specFirst: true,
      ready: clawsBefore(m, SPECCED_SPAWNS),
      // if shielding at 30.0, move in for the spec instead
      lures: new SpecLures(SPECCED_SPAWNS, () => healerAskedForShield(m)),
      home: MAIN_FAR_WEST,
      // return to spot between shots so you don't pull healers west
      kiteTo: MAIN_FAR_WEST,
    };
    // only shoot what's in range during the first call, stay west
    const shieldAt = () => m.time >= LAST_HEALER_SPAWN || healerAskedForShield(m);
    yield* fightCombatNpcs(m, { ...plan, chase: false, done: shieldAt });
    const shields = healerAskedForShield(m) && m.me.canStall("mind-shield");
    // if shielding, stay beside the fighter spawn for the specs
    const rest = shields ? { ...plan, home: BY_THE_FIGHTER_SPAWN, kiteTo: BY_THE_FIGHTER_SPAWN } : plan;
    if (shields) {
      yield* fightCombatNpcs(m, { ...rest, done: () => m.time >= LAST_HEALER_SPAWN });
      // healer called for it
      yield* m.expectedStall("mind-shield");
    }
    yield* fightCombatNpcs(m, { ...rest, chase: false, done: () => m.time >= FIRST_CALL_CHANGE });
    yield* endWithLobbyWalk(m, fightCombatNpcs(m, rest));
  },
});

// healer's call for a 1t stall at 30.0, extends the first call for its food on the 30s
function healerAskedForShield(m: AttackerApi): boolean {
  return heardChat(m, "sh", { role: "healer" });
}
