import { teammateScript } from "ba-sim";
import { fightCombatNpcs, takeArrows } from "ba-sim/strats";
import { FIGHTER_CAVE, HIDDEN_RUN } from "ba-sim/tiles";

/** An attacker who takes arrows, then kills fighters and rangers from beside their spawns. */
export default teammateScript({
  id: "stand-in-attacker",
  name: "Stand-in attacker",
  role: "attacker",
  waves: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10],
  *run(a) {
    a.keepCalling();
    yield* takeArrows(a, HIDDEN_RUN);
    yield* a.waitUntil(() => a.me.destination === null);
    yield* a.walkTo(FIGHTER_CAVE);
    yield* fightCombatNpcs(a, { chase: true });
  },
});
