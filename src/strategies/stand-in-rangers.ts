import { teammateScript } from "ba-sim";
import { attackCombatNpcs, takeArrows } from "ba-sim/strats";
import { FIGHTER_CAVE, HIDDEN_RUN } from "ba-sim/tiles";

/** A 2nd attacker who takes arrows, then kills rangers first and fighters otherwise, until combat is built. */
export default teammateScript({
  id: "stand-in-rangers",
  name: "Stand-in 2a (rangers)",
  role: "attacker",
  waves: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10],
  *run(a) {
    a.keepCalling();
    yield* takeArrows(a);
    yield* a.walkTo(HIDDEN_RUN);
    yield* a.walkTo(FIGHTER_CAVE);
    yield* attackCombatNpcs(a, { chase: true, prefer: "ranger" });
  },
});
