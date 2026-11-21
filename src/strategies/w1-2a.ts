import { chebyshev, teammateScript, tile, type CombatNpcView, type PlayerApi } from "ba-sim";
import { fightCombatNpcs, livingCombatNpc, takeArrows, tagThenClawSpec } from "ba-sim/strats";
import { RUN_UP_WEST_START } from "ba-sim/tiles";

// beside the ranger spawn (18, 45), where a claw spec reaches it
const BY_THE_RANGER_SPAWN = tile(19, 45);

// bow range, plus the 2 tiles a run covers while the click lands
const CLICK_RANGE = 9 + 2;
const inClickRange = (m: PlayerApi, npc: CombatNpcView | undefined) =>
  npc !== undefined && chebyshev(m.me.position, npc.position) <= CLICK_RANGE;
// the tick the last fighter and ranger spawn, which the attackers claw spec
const LAST_SPAWN = Math.round(24.0 / 0.6);
const lastRanger = ({ kind, spawnedOn }: CombatNpcView) => kind === "ranger" && spawnedOn >= LAST_SPAWN;

/**
 * Takes arrows and runs up out of the healers' sight. Tags the 6s ranger once it's in bow range, then claw specs it so
 * the reserves spawn on time. Bows rangers first, waiting beside the ranger spawn between kills, and claw specs the 24s
 * ranger.
 */
export default teammateScript({
  id: "w1-2a",
  name: "Standard 2a",
  role: "attacker",
  waves: [1],
  *run(m) {
    m.keepCalling();
    yield* takeArrows(m);
    // the recorded run-up, west then up the middle, out of the healers' sight
    yield* m.startWalking(RUN_UP_WEST_START);
    yield* m.waitUntilTime(6.0);
    yield* m.startWalking(BY_THE_RANGER_SPAWN);
    // clicks the ranger a tick before it's in bow range, so the attack's path barely leaves the run-up
    yield* m.waitUntil(() => inClickRange(m, livingCombatNpc(m, "ranger", 1)));
    yield* tagThenClawSpec(m, livingCombatNpc(m, "ranger", 1)!);
    yield* fightCombatNpcs(m, {
      prefer: "ranger",
      loadout: (npc) => (lastRanger(npc) ? "claws-only" : "bow"),
      spec: lastRanger,
      home: BY_THE_RANGER_SPAWN,
    });
  },
});
