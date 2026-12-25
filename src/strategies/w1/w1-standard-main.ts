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

// the last fighter and ranger spawn, which the attackers claw spec
const LAST_SPAWN = 24.0;
const lastFighter = (npc: CombatNpcView) => npc.kind === "fighter" && spawnedFrom(npc, LAST_SPAWN);

/**
 * Takes arrows and runs up out of the healers' sight. Tags the 6s fighter once it's in bow range, then claw specs it so
 * the reserves spawn on time. Bows fighters first, then claw specs the 24s fighter. Walks into the lobby as the wave
 * ends.
 */
export default attackerScript({
  id: "w1-standard-main",
  name: "Standard main",
  role: "attacker",
  waves: [1],
  formats: ["DuoAtt"],
  *run(m) {
    m.keepCalling();
    // the run-up, west then up the middle, out of the healers' sight
    // the claw specs always kill, so they need no super combat
    yield* takeArrows(m, RUN_UP_WEST_START, ["divine-ranging"]);
    yield* m.waitUntilTime(6.0);
    yield* m.startWalking(FIGHTER_CAVE);
    // clicks the fighter a tick before it's in bow range, so the attack's path barely leaves the run-up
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
