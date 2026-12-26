import { attackerScript, type CombatNpcView, type AttackerApi } from "ba-sim";
import { bowFor, clawsBefore, fightCombatNpcs, SpecLures, takeArrows, type FightPlan } from "ba-sim/utils/attacker";
import { heardChat } from "ba-sim/utils/calls";
import { runUpWest } from "ba-sim/utils/movement";
import { spawnedFrom } from "ba-sim/utils/penance";
import { endWithLobbyWalk } from "ba-sim/utils/wave-end";
import { BY_THE_FIGHTER_SPAWN, MAIN_FAR_WEST, RUN_UP_WEST_START } from "ba-sim/tiles";
import { FIRST_CALL_CHANGE } from "ba-sim/mechanics";

// the last healer spawns then, and the last call change follows
const LAST_HEALER_SPAWN = 30.0;
// the fighters the main claw specs spawn from then, the 30s and 36s
const SPECCED_SPAWNS = [30.0, 36.0];

const specced = (npc: CombatNpcView) => npc.kind === "fighter" && spawnedFrom(npc, SPECCED_SPAWNS[0]!);

// the healer's chat call for a 1-tick stall at 30.0, which keeps the first call for its food on the 30s healer
function healerAskedForShield(m: AttackerApi): boolean {
  return heardChat(m, "sh", { role: "healer" });
}

/**
 * Takes arrows and kills fighters from the far west, out of the healer spawn's sight, bowing them and claw speccing the
 * 30s and 36s fighters. When the healer calls "sh", walks in beside the fighter spawn and clicks the mind shield at 30.0.
 * Otherwise lures the 30s fighter with a bow tag from afar.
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
      // a main who shields at 30.0 moves in for the spec instead
      lures: new SpecLures(SPECCED_SPAWNS, () => healerAskedForShield(m)),
      home: MAIN_FAR_WEST,
      // back to the spot between bow attacks, so the attackers never pull healers west
      kiteTo: MAIN_FAR_WEST,
    };
    // only what's in bow range during the first call, so the main stays west
    const shieldAt = () => m.time >= LAST_HEALER_SPAWN || healerAskedForShield(m);
    yield* fightCombatNpcs(m, { ...plan, chase: false, done: shieldAt });
    const shields = healerAskedForShield(m) && m.me.canStall("mind-shield");
    // a main who shields fights from beside the fighter spawn from then on, for the claw specs
    const rest = shields ? { ...plan, home: BY_THE_FIGHTER_SPAWN, kiteTo: BY_THE_FIGHTER_SPAWN } : plan;
    if (shields) {
      yield* fightCombatNpcs(m, { ...rest, done: () => m.time >= LAST_HEALER_SPAWN });
      // the healer called for it
      yield* m.expectedStall("mind-shield");
    }
    yield* fightCombatNpcs(m, { ...rest, chase: false, done: () => m.time >= FIRST_CALL_CHANGE });
    yield* endWithLobbyWalk(m, fightCombatNpcs(m, rest));
  },
});
