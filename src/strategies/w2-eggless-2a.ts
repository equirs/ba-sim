import { teammateScript, tile } from "ba-sim";
import { attackCombatNpcs, takeArrows } from "ba-sim/strats";
import { RUN_UP_WEST_START } from "ba-sim/tiles";

const NEAR_RANGER_SPAWN = tile(26, 45);

/**
 * Takes arrows, moves up to kill rangers and help kill fighters.
 * Save special attack for 24s ranger and 30s fighter.
 * Unless an early runner was forced, main will shrink at 30,
 * allowing first call attack style to be used against last fighter.
 * If runner was forced, last fighter will spawn during second call (still spec it).
 */
export default teammateScript({
  id: "w2-eggless-2a",
  name: "Eggless",
  role: "attacker",
  waves: [2],
  *run(m) {
    m.keepCalling();
    yield* takeArrows(m);
    yield* m.startWalking(RUN_UP_WEST_START);
    yield* m.waitUntil(() => m.me.position.x <= 26);
    yield* m.startWalking(NEAR_RANGER_SPAWN);
    yield* attackCombatNpcs(m, {
      prefer: "ranger",
      chase: true,
      home: tile(24, 44),
    });
  },
});
