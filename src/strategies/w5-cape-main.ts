import { teammateScript } from "ba-sim";
import { attackCombatNpcs, takeArrows } from "ba-sim/strats";
import { FIGHTER_CAVE, HIDDEN_RUN } from "ba-sim/tiles";

// the stall starts on the call change tick, so the first call holds until 39.0
const CAPE_CLICK = 30.0;
// the last attack whose cooldown ends before the cape's click
const LAST_ATTACK_TICK = 47;

/** The main, who scrolls and stalls wave 5 with the Herblore cape emote. */
export default teammateScript({
  id: "w5-cape-main",
  name: "Herblore cape stall",
  role: "attacker",
  waves: [5],
  *run(m) {
    m.keepCalling();
    yield* takeArrows(m);
    yield* m.walkTo(HIDDEN_RUN);
    yield* m.walkTo(FIGHTER_CAVE);
    yield* attackCombatNpcs(m, { done: () => m.game.tick > LAST_ATTACK_TICK });
    yield* m.waitUntilTime(CAPE_CLICK);
    yield* m.stall("herblore-cape");
    yield* attackCombatNpcs(m);
  },
});
