import { healerScript, tile, type HealerApi, type PoisonFood, type ScriptSteps } from "ba-sim";
import { chebyshev, TICK, waveTick, eachTick } from "ba-sim/utils/basics";
import { feedAroundRunners, stockFirstCall, type Deadline } from "ba-sim/utils/healer";
import { walkOffRunnerPaths, type RunnerGuard } from "ba-sim/utils/movement";
import { deathTickAfter, livingHealer, expectFood } from "ba-sim/utils/penance";
import { RUNNER_SPAWN } from "ba-sim/tiles";
import { W4_STANDARD_FOODS } from "ba-sim/presets";

const BY_TRAP = tile(46, 38);
const FEED_SIXES = 9.0;
const EIGHTEEN_SECOND_SPAWN = 18.0;
// 1se of healer spawn
const BY_HEALER_SPAWN = tile(43, 44);
const THIRTY_SECOND_SPAWN = 30.0;
const FIRST_CALL_ENDS = 30.0;
const THIRTY_SECOND = 4;

// an e first runner goes right past, no need to step aside or stop feeding the 12s
const SOLO_GUARD: RunnerGuard = { ignore: ({ id, freeMovements }) => id === 1 && freeMovements[0] === "east" };
// With coll blocking, bumps rarely matter and waiting for runners loses healers. Solo def needs runners unbumped.
const TEAM_GUARD: RunnerGuard = { ignore: () => true };

// first call foods, by spawn order
const FIRST_CALL = [2, 5, 4];

/**
 * 2-5-4, then 7 on the 30s. Call "sh" if you want main to mind shield at 30.0, which lets you get a first call food on
 * the 30s, then both others.
 */
export default healerScript({
  id: "w4-standard-healer",
  name: "Standard healer",
  role: "healer",
  waves: [4],
  formats: ["DuoAtt"],
  codes: [{ text: "W4 1x (30)\n2 5 4 0/1\n0 0 0 7/6", end: 42.0 }],
  *run(h) {
    expectFood(h, W4_STANDARD_FOODS);
    h.keepCalling();
    const firstCall = yield* stockFirstCall(h, 1);
    yield* h.startWalking(BY_TRAP);
    yield* h.waitUntilTime(FEED_SIXES);
    const team = collectorBlocks(h);
    const guard = team ? TEAM_GUARD : SOLO_GUARD;
    const feed = (healerId: number, foods = FIRST_CALL[healerId - 1]!, deadline: Deadline = FIRST_CALL_ENDS) =>
      feedAroundRunners(h, healerId, foods, { deadline, ...guard });
    yield* feed(1);
    // After feeding the 12s, stand 1se of healer spawn to catch the 18s, whether it goes for def or coll. 12s comes
    // first, it has to die by 30.0. If it still needs food at 18.0, feed the 18s first.
    yield* feed(2, FIRST_CALL[1], EIGHTEEN_SECOND_SPAWN);
    const ticksToSpawn = waveTick(EIGHTEEN_SECOND_SPAWN - h.time);
    // solo def's runners come past here and can't be bumped
    if (ticksToSpawn > 0 && team) {
      yield* walkOffRunnerPaths(h, BY_HEALER_SPAWN, ticksToSpawn, guard);
    }
    const shielding = yield* feedRestOfFirstCall(h, firstCall, feed);
    yield* walkOffRunnerPaths(h, BY_HEALER_SPAWN, undefined, guard);
    yield* h.waitUntilTime(THIRTY_SECOND_SPAWN);
    yield* h.waitUntil(() => h.game.healer(THIRTY_SECOND) !== undefined, Infinity);
    const secondCall = yield* feedThirtySecond(h, firstCall, shielding, guard);
    for (const { id } of h.game.healers) {
      while (outlivesWaveEnd(h, id, secondCall())) {
        yield* feedAroundRunners(h, id, 1, { ...guard, food: secondCall });
      }
    }
  },
});

// coll is blocking if it's this close to the runner spawn, same check as def
const COLLECTOR_BLOCKING = 15;

function collectorBlocks(h: HealerApi): boolean {
  const [collector] = h.game.players("collector");
  return collector !== undefined && chebyshev(collector.position, RUNNER_SPAWN) <= COLLECTOR_BLOCKING;
}

const TO_SPAWN = 23.4;
const EIGHTEEN_SECOND = 3;

// finish 12s and 18s first call foods by their deadlines. returns whether you called "sh"
function* feedRestOfFirstCall(
  h: HealerApi,
  firstCall: PoisonFood,
  feed: (healerId: number, foods?: number, deadline?: Deadline) => ScriptSteps<unknown>,
): ScriptSteps<boolean> {
  // go by what each healer ate, a feed can land a tick after you stop
  const due = (id: number) => {
    const healer = h.game.healer(id);
    if (healer === undefined) {
      // not spawned = needs all its food, dead = needs none
      return id > h.game.healersOut ? FIRST_CALL[id - 1]! : 0;
    }
    return healer.dying ? 0 : Math.max(0, FIRST_CALL[id - 1]! - healer.foodsEaten);
  };
  const feedLeft = (id: number, deadline: Deadline) => feed(id, due(id), deadline);
  // Shield is optional for a 42.0 end, so skip "sh" if there's no spare food or time. Main checks at 30.0, so call it
  // once the first 3 healers are done. If 18s was poisoned late, it gets the spare food and there's no "sh".
  const lateEighteen = () => outlivesWaveEnd(h, EIGHTEEN_SECOND, firstCall);
  const spare = () => h.me.count(firstCall) - due(1) - due(2) - due(3);
  let [shielding, usedSpare] = [false, false];
  const callShield = () => {
    if (
      !shielding &&
      !usedSpare &&
      FIRST_CALL.every((_, i) => due(i + 1) === 0) &&
      !lateEighteen() &&
      spare() > 0 &&
      inTimeForShield(h)
    ) {
      shielding = true;
      h.chat("sh");
    }
  };
  // leave time to run back beside the healer spawn for the 30s
  const lastFeed = () => THIRTY_SECOND_SPAWN - TICK * (Math.ceil(chebyshev(h.me.position, BY_HEALER_SPAWN) / 2) + 1);
  const feedFirstCall = function* (): ScriptSteps {
    yield* feedLeft(3, TO_SPAWN);
    yield* feedLeft(2, TO_SPAWN);
    yield* h.waitUntilTime(TO_SPAWN);
    yield* feedLeft(3, lastFeed);
    yield* feedLeft(2, lastFeed);
    usedSpare = lateEighteen();
    while (lateEighteen() && h.me.count(firstCall) > due(2) && h.time < lastFeed() - TICK / 2) {
      yield* feed(EIGHTEEN_SECOND, 1, lastFeed);
    }
  };
  yield* eachTick(callShield, feedFirstCall());
  callShield();
  return shielding;
}

const WAVE_END = waveTick(42.0);

// whether it outlives the 42.0 end, e.g. its foods were late
function outlivesWaveEnd(h: HealerApi, healerId: number, call: PoisonFood): boolean {
  const healer = livingHealer(h, healerId);
  return healer !== undefined && h.me.count(call) > 0 && deathTickAfter(healer, 0, h.game.tick) > WAVE_END;
}

// latest arrival at the healer spawn that still gets a first call food on the 30s
const LAST_ARRIVAL = 29.4;

// Must be beside the 30s spawn a tick before the 30.0 feed, clicking on the arrival tick lands late. An unfinished feed
// lands first, so you leave a tick later.
function inTimeForShield(h: HealerApi): boolean {
  const landingFeed = h.me.idle ? 0 : 1;
  const arrival = h.time + TICK * (h.previewLandings(h.clicks.walk(BY_HEALER_SPAWN)).length + landingFeed);
  return arrival <= LAST_ARRIVAL + TICK / 2;
}

const OTHER_POISONS = (call: PoisonFood): PoisonFood[] =>
  (["poisoned-tofu", "poisoned-worms", "poisoned-meat"] as const).filter((food) => food !== call);

// second call foods on the 30s
const SECOND_CALL = 6;

// Feed the first call's food during the shield, then both others on the next two ticks since you can't see a guess's
// result until after the next click. Go off what it ate or the heard call after that. Makes up for a first call food
// that didn't land.
function* feedThirtySecond(
  h: HealerApi,
  firstCall: PoisonFood,
  shielding: boolean,
  guard: RunnerGuard,
): ScriptSteps<() => PoisonFood> {
  const secondCall = newCallFood(h, firstCall, THIRTY_SECOND);
  if (shielding && h.heard === firstCall && h.me.count(firstCall) > 0) {
    yield* h.send(h.clicks.feed(THIRTY_SECOND, firstCall));
  } else {
    // no shield, so a guess at 30.0 would still hit the first call
    yield* h.wait();
  }
  for (const food of OTHER_POISONS(firstCall)) {
    secondCall();
    yield* h.send(h.clicks.feed(THIRTY_SECOND, food));
  }
  const foods = SECOND_CALL + 1 - foodsEaten(h, THIRTY_SECOND);
  yield* feedAroundRunners(h, THIRTY_SECOND, foods, { ...guard, food: secondCall });
  return secondCall;
}

// The new call, either heard or from what the healer ate. If the food left your inventory and it ate, it's right. Read
// it every tick.
function newCallFood(h: HealerApi, firstCall: PoisonFood, healerId: number): () => PoisonFood {
  const foods = OTHER_POISONS(firstCall);
  let right: PoisonFood | null = null;
  let [held, eaten] = [foods.map((food) => h.me.count(food)), foodsEaten(h, healerId)];
  return () => {
    const [nowHeld, nowEaten] = [foods.map((food) => h.me.count(food)), foodsEaten(h, healerId)];
    foods.forEach((food, i) => {
      if (nowHeld[i]! < held[i]!) {
        right = nowEaten > eaten ? food : foods[1 - i]!;
      }
    });
    [held, eaten] = [nowHeld, nowEaten];
    const heard = h.heard;
    return heard !== null && heard !== firstCall ? heard : (right ?? foods[0]!);
  };
}

function foodsEaten(h: HealerApi, healerId: number): number {
  return h.game.healer(healerId)?.foodsEaten ?? 0;
}
