import { teammateScript, tile } from "ba-sim";
import { attackCombatNpcs, holdWaveEndCheck, takeArrows } from "ba-sim/strats";
import { RUN_UP_WEST_START } from "ba-sim/tiles";

const NEAR_FIGHTER_SPAWN = tile(26, 45);
// when to click shrink-me-quick if first runner went s, to force early spawn
const SHRINK_CHECK = 17.4;
// only if spawn times weren't offset by forcing early runner
const LAST_FIGHTER_SPAWN = 30.0;
// the 36.0 spawn check, which a shrink landing on it pushes back 3 ticks
const WAVE_END_CHECK_TICK = 60;
const SHRINK_TICKS = 3;

/**
 * Takes arrows, moves up to kill fighters and help kill rangers.
 * Forces an early runner reserve if first runner s.
 * Forces wave end if an early runner wasn't forced.
 */
export default teammateScript({
  id: "w2-eggless-main",
  name: "W2 eggless main",
  role: "attacker",
  waves: [2],
  *run(m) {
    m.keepCalling();
    yield* takeArrows(m);
    yield* m.startWalking(RUN_UP_WEST_START);
    yield* m.waitUntil(() => m.me.position.x <= 26);
    yield* m.startWalking(NEAR_FIGHTER_SPAWN);
    yield* attackCombatNpcs(m, {
      prefer: "fighter",
      chase: true,
      home: tile(24, 44),
      done: () => m.time >= SHRINK_CHECK,
    });
    // first runner s will die 19.8 on nw food. perform shrink at 17.4 to push 18s spawn check back.
    // if done correctly, last runner spawns 19.8 instead of 24
    if (m.game.runner(1)?.freeMovements[0] === "south") {
      yield* m.stall("shrink");
      yield* attackCombatNpcs(m, { prefer: "fighter" });
      // let wave end naturally
    } else {
      // let second attacker spec the last fighter
      yield* attackCombatNpcs(m, { prefer: "fighter", done: () => m.time >= LAST_FIGHTER_SPAWN });
      yield* m.stall("shrink");
      // shrink over the 36.0 check, then hold it until the last death: 37.8 if last runner s, 40.2 otherwise
      yield* attackCombatNpcs(m, { prefer: "fighter", done: () => m.game.tick >= WAVE_END_CHECK_TICK - 1 });
      yield* m.stall("shrink");
      yield* holdWaveEndCheck(m, WAVE_END_CHECK_TICK + SHRINK_TICKS);
    }
  },
});
