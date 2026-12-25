import { attackerScript, tile, type CombatNpcView } from "ba-sim";
import { clawsBefore, fightCombatNpcs, takeArrows, tagThenClawSpec, withinClickRange } from "ba-sim/utils/attacker";
import { livingCombatNpc, spawnedFrom } from "ba-sim/utils/penance";
import { RUN_UP_WEST_START } from "ba-sim/tiles";

// beside the ranger spawn (18, 45), where a claw spec reaches it
const BY_THE_RANGER_SPAWN = tile(19, 45);

// the last fighter and ranger spawn, which the attackers claw spec
const LAST_SPAWN = 24.0;
const lastRanger = (npc: CombatNpcView) => npc.kind === "ranger" && spawnedFrom(npc, LAST_SPAWN);

/**
 * Takes arrows and runs up out of the healers' sight. Tags the 6s ranger once it's in bow range, then claw specs it so
 * the reserves spawn on time. Bows rangers first, waiting beside the ranger spawn between kills, and claw specs the 24s
 * ranger.
 */
export default attackerScript({
  id: "w1-standard-2a",
  name: "Standard 2a",
  role: "attacker",
  waves: [1],
  formats: ["DuoAtt"],
  *run(m) {
    m.keepCalling();
    // the run-up, west then up the middle, out of the healers' sight
    // the claw specs always kill, so they need no super combat
    yield* takeArrows(m, RUN_UP_WEST_START, ["divine-ranging"]);
    yield* m.waitUntilTime(6.0);
    yield* m.startWalking(BY_THE_RANGER_SPAWN);
    // clicks the ranger a tick before it's in bow range, so the attack's path barely leaves the run-up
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
