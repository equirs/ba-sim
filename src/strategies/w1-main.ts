import { chebyshev, teammateScript, type CombatNpcView, type PlayerApi } from "ba-sim";
import { fightCombatNpcs, livingCombatNpc, takeArrows, tagThenClawSpec } from "ba-sim/strats";
import { FIGHTER_CAVE, RUN_UP_WEST_START } from "ba-sim/tiles";

// bow range, plus the 2 tiles a run covers while the click lands
const CLICK_RANGE = 9 + 2;
const inClickRange = (m: PlayerApi, npc: CombatNpcView | undefined) =>
  npc !== undefined && chebyshev(m.me.position, npc.position) <= CLICK_RANGE;
// the tick the last fighter and ranger spawn, which the attackers claw spec
const LAST_SPAWN = Math.round(24.0 / 0.6);
const lastFighter = ({ kind, spawnedOn }: CombatNpcView) => kind === "fighter" && spawnedOn >= LAST_SPAWN;

/**
 * Takes arrows and runs up out of the healers' sight. Tags the 6s fighter once it's in bow range, then claw specs it so
 * the reserves spawn on time. Bows fighters first, then claw specs the 24s fighter.
 */
export default teammateScript({
  id: "w1-main",
  name: "Standard main",
  role: "attacker",
  waves: [1],
  *run(m) {
    m.keepCalling();
    yield* takeArrows(m);
    // the recorded run-up, west then up the middle, out of the healers' sight
    yield* m.startWalking(RUN_UP_WEST_START);
    yield* m.waitUntilTime(6.0);
    yield* m.startWalking(FIGHTER_CAVE);
    // clicks the fighter a tick before it's in bow range, so the attack's path barely leaves the run-up
    yield* m.waitUntil(() => inClickRange(m, livingCombatNpc(m, "fighter", 1)));
    yield* tagThenClawSpec(m, livingCombatNpc(m, "fighter", 1)!);
    yield* fightCombatNpcs(m, {
      prefer: "fighter",
      loadout: (npc) => (lastFighter(npc) ? "claws-only" : "bow"),
      spec: lastFighter,
      home: FIGHTER_CAVE,
    });
  },
});
