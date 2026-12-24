import { teammateScript, tile, type CombatNpcView, type PlayerApi, type ScriptSteps, type Tile } from "ba-sim";
import { bowFor, clawsBefore, fightCombatNpcs, tagWithBow, takeArrows, type FightPlan } from "ba-sim/utils/attacker";
import { typedTime } from "ba-sim/utils/basics";
import { guessOrder, heardStyle, waitForEggToTell } from "ba-sim/utils/calls";
import { runUpWest } from "ba-sim/utils/movement";
import { spawnedFrom } from "ba-sim/utils/penance";
import { guaranteedInterface, holdWaveEndCheck, penanceLeftToSpawn, waitForHealerOut } from "ba-sim/utils/wave-end";
import { RUN_UP_WEST_START } from "ba-sim/tiles";

// far west by the ranger spawn, where the main stands during the first call unless moving out to claw spec
const WEST_WAIT = tile(16, 44);
// by the fighter cave, where the main shrinks and claw specs, close enough to keep runners rendered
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
// the walk in toward the fighter cave, a tick before a shrink
const TOWARD_THE_RUNNERS = 29.4;
const FIRST_CALL_END = 30.0;
// the main claw specs the fighters spawning from then, the 30s and 36s
const SPECCED_FROM = 30.0;
const THIRTY_SIX = 36.0;

const specced = (npc: CombatNpcView) => npc.kind === "fighter" && spawnedFrom(npc, SPECCED_FROM);

// fighters first, back to the spot between bow attacks, and the melee switch for the specs
function fightersFrom(m: PlayerApi, spot: Tile, done: () => boolean, chase = true): FightPlan {
  return {
    prefer: "fighter",
    loadout: (npc) => (specced(npc) ? "claws" : bowFor(m, npc)),
    spec: specced,
    specFirst: true,
    // not ahead of the 30s, which a blue first call has the main tag with the bow
    ready: clawsBefore(m, [THIRTY_SIX]),
    home: spot,
    kiteTo: spot,
    chase,
    done,
  };
}

function* waitUntilTick(m: PlayerApi, tick: number): ScriptSteps {
  yield* m.waitUntil(() => m.game.tick >= tick, Infinity);
}

// A strength cape over the next check moves it to the cape's end. The note and tablet read just before it queue their
// seconds, which force the check from the cape's end to the last death. A cape after 46.8 ends the wave late, so the
// main calls the end time, e.g. "66" for a cape at 57.0.
function* forceWaveEnd(m: PlayerApi, lastSpawn: number): ScriptSteps {
  let check = lastSpawn;
  while (penanceLeftToSpawn(m)) {
    check += SPAWN_INTERVAL_TICKS;
    yield* waitUntilTick(m, check);
  }
  // mains wear the cape at least a tick ahead of the emote
  yield* waitUntilTick(m, check + EMOTE_DELAY_TICKS - 1);
  yield* m.wearForStall("strength-cape");
  yield* waitUntilTick(m, check + EMOTE_DELAY_TICKS);
  // a fighter or ranger's attack refuses the cape for a while, so the cape waits it out and goes on late
  yield* m.waitUntil(() => !m.me.inCombat, Infinity);
  const firstCheck = m.game.tick + 1 + STRENGTH_CAPE_TICKS;
  if (firstCheck > USUAL_END_TICK) {
    m.chat(typedTime(firstCheck));
  }
  yield* m.stall("strength-cape", ...guaranteedInterface(m));
  yield* holdWaveEndCheck(m);
}

// A shrink at 30.0 holds a first call of red or green eggs until 32.4, so the collector can take them, and the 2a tags
// the 30s fighter. Blue eggs don't help this strat, so the collector waits for the next call instead, and the main tags
// the 30s fighter at 30.0 with the first guess at the new call. The scroller's attack then always answers the new call.
function* holdEggCall(m: PlayerApi): ScriptSteps {
  const firstCall = heardStyle(m);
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

/**
 * Helps kill fighters from out of the healer spawn's sight, and claw specs the 30s and 36s ones. Then lures the 42s
 * down the lane to the healer player, and forces the wave end once every healer is out. If the 36s or 42s spawn late,
 * each step follows the actual spawn.
 */
export default teammateScript({
  id: "w6-57s-main",
  name: "57s main",
  role: "attacker",
  waves: [6],
  formats: ["DuoAtt"],
  *run(m) {
    m.keepCalling();
    yield* takeArrows(m, RUN_UP_WEST_START);
    yield* runUpWest(m, WEST_WAIT);
    // only what's in bow range during the first call, so the main stays west
    yield* fightCombatNpcs(
      m,
      fightersFrom(m, WEST_WAIT, () => m.time >= TOWARD_THE_RUNNERS, false),
    );
    // a main who shrinks moves in first; one who tags the 30s fighter from the spot moves in after
    const shrinks = (yield* waitForEggToTell(m)) !== "blue-egg";
    if (shrinks) {
      yield* m.send(m.clicks.walk(NEAR_RUNNER_SPAWN));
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
    yield* m.send(m.clicks.walk(LURE_THE_42S));
    yield* waitUntilTick(m, thirtySix + SPAWN_INTERVAL_TICKS);
    yield* waitForHealerOut(m, FORTY_TWO_SECOND);
    const fortyTwo = m.game.tick;
    yield* m.send(m.clicks.walk(END_OF_THE_LANE));
    yield* forceWaveEnd(m, fortyTwo);
  },
});
