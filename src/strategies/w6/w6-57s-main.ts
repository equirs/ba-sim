import { attackerScript, tile, type CombatNpcView, type AttackerApi, type ScriptSteps, type Tile } from "ba-sim";
import { bowFor, clawsBefore, fightCombatNpcs, tagWithBow, takeArrows, type FightPlan } from "ba-sim/utils/attacker";
import { typedTime } from "ba-sim/utils/basics";
import { guessOrder, waitForEggToTell } from "ba-sim/utils/calls";
import { runUpWest } from "ba-sim/utils/movement";
import { spawnedFrom } from "ba-sim/utils/penance";
import { guaranteedInterface, holdWaveEndCheck, penanceLeftToSpawn, waitForHealerOut } from "ba-sim/utils/wave-end";
import { MAIN_FAR_WEST, RUN_UP_WEST_START } from "ba-sim/tiles";
import { SPAWN_INTERVAL_TICKS, STALL_TICKS } from "ba-sim/mechanics";

// by the fighter cave, shrink and spec here. close enough to keep runners rendered
const NEAR_RUNNER_SPAWN = tile(24, 46);
// in the 42s's los when it spawns, so it targets you
const LURE_THE_42S = tile(36, 32);
// down the x = 37 lane, brings the 42s to 1n of the healer
const END_OF_THE_LANE = tile(37, 30);
const THIRTY_SIX_SECOND = 5;
const FORTY_TWO_SECOND = 6;
// counting from the 36s spawn, keeps it on the coll
const LURE_DELAY_TICKS = 2;
// walk toward the fighter cave, a tick before shrinking
const TOWARD_THE_RUNNERS = 29.4;

/**
 * Fight from the west, claw spec 30s and 36s fighters. Lure the 42s down the lane to the healer, then force the wave
 * end once all healers are out.
 * If the 36s or 42s spawn late, go by when they actually spawn.
 */
export default attackerScript({
  id: "w6-57s-main",
  name: "57s main",
  role: "attacker",
  waves: [6],
  formats: ["DuoAtt"],
  *run(m) {
    m.keepCalling();
    yield* takeArrows(m, RUN_UP_WEST_START);
    yield* runUpWest(m, MAIN_FAR_WEST);
    // only shoot what's in range during the first call, stay west
    yield* fightCombatNpcs(
      m,
      fightersFrom(m, MAIN_FAR_WEST, () => m.time >= TOWARD_THE_RUNNERS, false),
    );
    // if shrinking, move in first. otherwise tag the 30s fighter from here, then move in
    const shrinks = (yield* waitForEggToTell(m)) !== "blue-egg";
    if (shrinks) {
      yield* m.startWalking(NEAR_RUNNER_SPAWN);
    }
    yield* holdEggCall(m);
    yield* fightCombatNpcs(
      m,
      fightersFrom(m, NEAR_RUNNER_SPAWN, () => m.time >= 36.0),
    );
    yield* waitForHealerOut(m, THIRTY_SIX_SECOND);
    const thirtySix = m.game.tick;
    yield* fightCombatNpcs(
      m,
      fightersFrom(m, NEAR_RUNNER_SPAWN, () => m.game.tick >= thirtySix + LURE_DELAY_TICKS),
    );
    yield* m.startWalking(LURE_THE_42S);
    yield* waitUntilTick(m, thirtySix + SPAWN_INTERVAL_TICKS);
    yield* waitForHealerOut(m, FORTY_TWO_SECOND);
    const fortyTwo = m.game.tick;
    yield* m.startWalking(END_OF_THE_LANE);
    yield* forceWaveEnd(m, fortyTwo);
  },
});

// spec 30s and 36s fighters
const SPECCED_FROM = 30.0;
const THIRTY_SIX = 36.0;
const specced = (npc: CombatNpcView) => npc.kind === "fighter" && spawnedFrom(npc, SPECCED_FROM);

// fighters first, back to the spot between shots, melee switch for specs
function fightersFrom(m: AttackerApi, spot: Tile, done: () => boolean, chase = true): FightPlan {
  return {
    prefer: "fighter",
    loadout: (npc) => (specced(npc) ? "claws" : bowFor(m, npc)),
    spec: specced,
    specFirst: true,
    // not before the 30s, since you bow tag it if first call is blue
    ready: clawsBefore(m, [THIRTY_SIX]),
    home: spot,
    kiteTo: spot,
    chase,
    done,
  };
}

const FIRST_CALL_END = 30.0;

// Red/green first call: shrink at 30.0 to hold it until 32.4 so coll can grab eggs, 2a tags the 30s fighter.
// Blue: useless here, so don't shrink. Guess the new call by tagging the 30s fighter at 30.0, scroller always hits on
// the new call.
function* holdEggCall(m: AttackerApi): ScriptSteps {
  const firstCall = m.heard;
  yield* m.waitUntilTime(FIRST_CALL_END);
  if ((yield* waitForEggToTell(m)) !== "blue-egg") {
    yield* m.expectedStall("shrink");
    return;
  }
  const fighter = m.game.combatNpcs.find(
    (npc) => npc.kind === "fighter" && !npc.dying && spawnedFrom(npc, FIRST_CALL_END),
  );
  if (fighter !== undefined) {
    yield* tagWithBow(m, fighter, firstCall === null ? undefined : guessOrder(firstCall)[0]);
  }
}

function* waitUntilTick(m: AttackerApi, tick: number): ScriptSteps {
  yield* m.waitUntil(() => m.game.tick >= tick, Infinity);
}

// counting from the last spawn, 46.8 if the 42s is on time
const EMOTE_DELAY_TICKS = 8;
// 57.0, when a cape at 46.8 ends
const USUAL_END_TICK = 95;

// Strength cape over the next check moves it to when the cape ends. Read note and tablet right before so they queue and
// force the check until the last death.
// If you cape after 46.8, call the end time, e.g. "66" for a cape at 57.0.
function* forceWaveEnd(m: AttackerApi, lastSpawn: number): ScriptSteps {
  let check = lastSpawn;
  while (penanceLeftToSpawn(m)) {
    check += SPAWN_INTERVAL_TICKS;
    yield* waitUntilTick(m, check);
  }
  // wear the cape at least a tick before emoting
  yield* waitUntilTick(m, check + EMOTE_DELAY_TICKS - 1);
  yield* m.wearForStall("strength-cape");
  yield* waitUntilTick(m, check + EMOTE_DELAY_TICKS);
  // can't cape right after being hit, so wait it out
  yield* m.waitUntil(() => !m.me.inCombat, Infinity);
  const firstCheck = m.game.tick + 1 + STALL_TICKS["strength-cape"];
  if (firstCheck > USUAL_END_TICK) {
    m.chat(typedTime(firstCheck));
  }
  yield* m.stall("strength-cape", ...guaranteedInterface(m));
  yield* holdWaveEndCheck(m);
}
