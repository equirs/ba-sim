import { attackerScript, type CombatNpcView } from "ba-sim";
import { clawsBefore, fightCombatNpcs, takeArrows, tagThenClawSpec, withinClickRange } from "ba-sim/utils/attacker";
import { livingCombatNpc, spawnedFrom } from "ba-sim/utils/penance";
import { BY_THE_RANGER_SPAWN, RUN_UP_WEST_START } from "ba-sim/tiles";

// last spawn, claw spec these
const LAST_SPAWN = 24.0;
const lastRanger = (npc: CombatNpcView) => npc.kind === "ranger" && spawnedFrom(npc, LAST_SPAWN);

/**
 * Grab arrows, run up west side, tag (and if not dead, spec) 6s ranger. Continue killing rangers, spec last one at 24s.
 */
export default attackerScript({
  id: "w1-standard-2a",
  name: "Standard 2a",
  role: "attacker",
  waves: [1],
  formats: ["DuoAtt"],
  *run(m) {
    m.keepCalling();
    // claw specs on w1 don't require scb pots, they're guaranteed to kill at level 5 attacker
    yield* takeArrows(m, RUN_UP_WEST_START, ["divine-ranging"]);
    yield* m.waitUntilTime(6.0);
    yield* m.startWalking(BY_THE_RANGER_SPAWN);
    // wait until a tick before we're in tagging range to attack
    yield* m.waitUntil(() => withinClickRange(m, livingCombatNpc(m, "ranger", 1)));
    yield* tagThenClawSpec(m, livingCombatNpc(m, "ranger", 1)!);
    yield* fightCombatNpcs(m, {
      prefer: "ranger",
      loadout: (npc) => (lastRanger(npc) ? "claws-only" : "bow"),
      spec: lastRanger,
      ready: clawsBefore(m, [LAST_SPAWN], "claws-only"),
      home: BY_THE_RANGER_SPAWN,
    });
  },
});
