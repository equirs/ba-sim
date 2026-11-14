import { teammateScript, tile, type PlayerApi, type ScriptSteps } from "ba-sim";
import {
  attackCombatNpcs,
  holdWaveEndCheck,
  penanceLeftToSpawn,
  takeArrows,
  typedTime,
  waitForHealerOut,
} from "ba-sim/strats";
import { RUN_UP_WEST_START } from "ba-sim/tiles";

// out of the healer spawn's sight, which keeps the 36s on the collector, and close enough to keep runners rendered
const WEST_WAIT = tile(22, 44);
const NEAR_RUNNER_SPAWN = tile(24, 46);
// in the 42s's sight at its spawn, so it targets the main
const LURE_THE_42S = tile(36, 32);
// down the x = 37 lane, which brings the 42s onto the healer player, 1 north of them
const END_OF_THE_LANE = tile(37, 30);
const THIRTY_SIX_SECOND = 5;
const FORTY_TWO_SECOND = 6;
const SPAWN_INTERVAL_TICKS = 10;
// from the 36s's spawn, which leaves it on the collector
const LURE_DELAY_TICKS = 2;
// from the last spawn, which is 46.8 when the 42s comes at 42.0
const EMOTE_DELAY_TICKS = 8;
const STRENGTH_CAPE_TICKS = 15;
// 57.0, the end of a cape at 46.8
const USUAL_END_TICK = 95;
// the walk toward the runner spawn, a tick before the stall
const TOWARD_THE_RUNNERS = 29.4;
const FIRST_CALL_END = 30.0;

function* waitUntilTick(m: PlayerApi, tick: number): ScriptSteps {
  yield* m.waitUntil(() => m.game.tick >= tick, Infinity);
}

// A strength cape over the next check moves it to the cape's end, and interfaces queued before the emote force it to the
// last death. Real mains queue a note and a stone tablet just before the emote, then walk to dismiss what's left. A cape
// after 46.8 ends the wave late, so the main calls the end time, e.g. "66" for a cape at 57.0 (user).
function* forceWaveEnd(m: PlayerApi, lastSpawn: number): ScriptSteps {
  let check = lastSpawn;
  while (penanceLeftToSpawn(m)) {
    check += SPAWN_INTERVAL_TICKS;
    yield* waitUntilTick(m, check);
  }
  yield* waitUntilTick(m, check + EMOTE_DELAY_TICKS);
  const firstCheck = m.game.tick + 1 + STRENGTH_CAPE_TICKS;
  if (firstCheck > USUAL_END_TICK) {
    m.chat(typedTime(firstCheck));
  }
  yield* m.stall("strength-cape");
  yield* holdWaveEndCheck(m, firstCheck);
}

// A shrink at 30.0 holds a first call of red or green eggs until 32.4, so the collector can take them. Blue eggs don't
// help this strat, so the collector waits for the next call instead.
function* holdEggCall(m: PlayerApi): ScriptSteps {
  yield* m.waitUntilTime(FIRST_CALL_END);
  if (m.game.eggCall !== "blue-egg") {
    yield* m.stall("shrink");
  }
}

/**
 * Helps kill fighters from out of the healer spawn's sight, then lures the 42s down the lane to where the healer player
 * already stands to spam the 36s, and forces the wave end once every healer is out. If the 36s or 42s spawn late, each step
 * follows the actual spawn.
 */
export default teammateScript({
  id: "w6-57s-main",
  name: "57s main",
  role: "attacker",
  waves: [6],
  *run(m) {
    m.keepCalling();
    yield* takeArrows(m);
    yield* m.walkTo(RUN_UP_WEST_START);
    yield* m.walkTo(WEST_WAIT);
    yield* attackCombatNpcs(m, { prefer: "fighter", done: () => m.time >= TOWARD_THE_RUNNERS });
    yield* m.send(m.clicks.walk(NEAR_RUNNER_SPAWN));
    yield* holdEggCall(m);
    yield* attackCombatNpcs(m, { prefer: "fighter", done: () => m.time >= 36.0 });
    yield* waitForHealerOut(m, THIRTY_SIX_SECOND);
    const thirtySix = m.game.tick;
    yield* attackCombatNpcs(m, { prefer: "fighter", done: () => m.game.tick >= thirtySix + LURE_DELAY_TICKS });
    yield* m.send(m.clicks.walk(LURE_THE_42S));
    yield* waitUntilTick(m, thirtySix + SPAWN_INTERVAL_TICKS);
    yield* waitForHealerOut(m, FORTY_TWO_SECOND);
    const fortyTwo = m.game.tick;
    yield* m.send(m.clicks.walk(END_OF_THE_LANE));
    yield* forceWaveEnd(m, fortyTwo);
  },
});
