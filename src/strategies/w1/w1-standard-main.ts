import { attackerScript, type CombatNpcView } from "ba-sim";
import {
  clawsBefore,
  fightCombatNpcs,
  takeArrows,
  tagThenClawSpec,
  withinClickRange,
  type FightPlan,
} from "ba-sim/utils/attacker";
import { livingCombatNpc, spawnedFrom } from "ba-sim/utils/penance";
import { endWithLobbyWalk } from "ba-sim/utils/wave-end";
import { FIGHTER_CAVE, RUN_UP_WEST_START } from "ba-sim/tiles";

// last spawn, claw spec these
const LAST_SPAWN = 24.0;
const lastFighter = (npc: CombatNpcView) => npc.kind === "fighter" && spawnedFrom(npc, LAST_SPAWN);

/**
 * Grab arrows, run up west side. Tag 6s fighter (claw spec if it doesn't die), kill fighters, claw spec last one at 24s.
 * Wave ends naturally, just end it with movement.
 */
export default attackerScript({
  id: "w1-standard-main",
  name: "Standard main",
  role: "attacker",
  waves: [1],
  formats: ["DuoAtt"],
  *run(m) {
    m.keepCalling();
    // claw specs on w1 don't require scb pots, they're guaranteed to kill at level 5 attacker
    yield* takeArrows(m, RUN_UP_WEST_START, ["divine-ranging"]);
    yield* m.waitUntilTime(6.0);
    yield* m.startWalking(FIGHTER_CAVE);
    // wait until a tick before we're in tagging range to attack
    yield* m.waitUntil(() => withinClickRange(m, livingCombatNpc(m, "fighter", 1)));
    yield* tagThenClawSpec(m, livingCombatNpc(m, "fighter", 1)!);
    const plan: FightPlan = {
      prefer: "fighter",
      loadout: (npc) => (lastFighter(npc) ? "claws-only" : "bow"),
      spec: lastFighter,
      ready: clawsBefore(m, [LAST_SPAWN], "claws-only"),
      home: FIGHTER_CAVE,
    };
    yield* endWithLobbyWalk(m, fightCombatNpcs(m, plan));
  },
});
