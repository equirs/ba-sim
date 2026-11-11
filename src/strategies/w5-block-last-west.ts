import { teammateScript } from "ba-sim";
import { attackCombatNpcs, takeArrows } from "ba-sim/strats";
import { FIGHTER_CAVE, HIDDEN_RUN, WEST_MOVEMENT_END } from "ba-sim/tiles";

const LAST_RUNNER = 5;

/** An attacker who waits by the fighter cave, then blocks wave 5's last runner's west movement once it spawns. */
export default teammateScript({
  id: "w5-block-last-west",
  name: "Block a last west runner",
  role: "attacker",
  waves: [5],
  *run(a) {
    a.keepCalling();
    yield* takeArrows(a);
    yield* a.walkTo(HIDDEN_RUN);
    yield* a.walkTo(FIGHTER_CAVE);
    yield* attackCombatNpcs(a, { done: () => a.game.runner(LAST_RUNNER) !== undefined });
    yield* a.walkTo(WEST_MOVEMENT_END);
    a.note("attacker blocking");
    yield* attackCombatNpcs(a);
  },
});
