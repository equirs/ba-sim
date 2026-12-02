import { chebyshev, healerScript, tile, type HealerApi, type PoisonFood, type ScriptSteps } from "ba-sim";
import {
  deathAfter,
  feedAroundRunners,
  healersOut,
  walkOffRunnerPaths,
  type Deadline,
  type RunnerGuard,
} from "ba-sim/strats";
import { HEALER_DISPENSER, RUNNER_SPAWN } from "ba-sim/tiles";

// from the user's recordings
const TAKE = 1.2;
const STOCK = 2.4;
const LEAVE = 3.0;
const BY_TRAP = tile(46, 38);
const FEED_SIXES = 9.0;
const EIGHTEEN_SECOND_SPAWN = 18.0;
const TO_SPAWN = 23.4;
// 1 south-east of the healer spawn
const BY_HEALER_SPAWN = tile(43, 44);
const THIRTY_SECOND_SPAWN = 30.0;
// the latest arrival beside the healer spawn that still lands the first call's food on the 30s
const LAST_ARRIVAL = 29.4;
const FIRST_CALL_ENDS = 30.0;
const THIRTY_SECOND = 4;
const EIGHTEEN_SECOND = 3;
const TICK = 0.6;
const WAVE_END = Math.round(42.0 / TICK);

// an east first runner passes without the healer needing to step aside, so feeding the 12s goes on (user)
const SOLO_GUARD: RunnerGuard = { ignore: ({ id, freeMovements }) => id === 1 && freeMovements[0] === "east" };
// With the collector blocking west runners, a bump only slows the wave when a player blocks a runner's way for long,
// and holding for runners loses healers (user). The solo defender's strat needs its runners unbumped.
const TEAM_GUARD: RunnerGuard = { ignore: () => true };
// a collector this close to the runner spawn blocks the west runners, as the defender judges it
const COLLECTOR_BLOCKING = 15;

// foods per healer by spawn order in the first call, then the second call's on the 30s healer (user)
const FIRST_CALL = [2, 5, 4];
const SECOND_CALL = 6;

/**
 * Takes 5 of the first call's food and stocks once, on time. Feeds 2-5-4 from the recorded spots, calls "sh" in chat
 * for the main's 1-tick stall at 30.0 when the first call's food can still land on the 30s healer, then feeds it that
 * food as it spawns and both other foods on the next two ticks, then the new call's food until it ate 7. Never bumps a
 * runner.
 */
export default healerScript({
  id: "w4-healer",
  name: "Standard",
  role: "healer",
  waves: [4],
  codes: [{ text: "W4 1x (30)\n2 5 4 0/1\n0 0 0 7/6", end: 42.0 }],
  *run(h) {
    h.keepCalling();
    // the healer heads for the dispenser at once and calls on the way (user)
    yield* h.send(h.clicks.walk(HEALER_DISPENSER));
    const firstCall = yield* h.hearCall();
    yield* h.waitUntilTime(TAKE);
    yield* h.send(h.clicks.takePoison(firstCall));
    yield* h.waitUntilTime(STOCK);
    yield* h.send(h.clicks.stockPoison());
    yield* h.waitUntilTime(LEAVE);
    yield* h.send(h.clicks.walk(BY_TRAP));
    yield* h.waitUntilTime(FEED_SIXES);
    const team = collectorBlocks(h);
    const guard = team ? TEAM_GUARD : SOLO_GUARD;
    const feed = (healerId: number, foods = FIRST_CALL[healerId - 1]!, deadline: Deadline = FIRST_CALL_ENDS) =>
      feedAroundRunners(h, healerId, foods, { deadline, ...guard });
    yield* feed(1);
    // Once the 12s has its foods, the player stands 1 south-east of the healer spawn for the 18s, which catches it
    // whether it lures onto the defender or onto the collector nearby (user). The 12s comes first, since it must die
    // by 30.0 for the 30s spawn; any 12s food left at 18.0 waits until after the 18s's (user).
    yield* feed(2, FIRST_CALL[1], EIGHTEEN_SECOND_SPAWN);
    const ticksToSpawn = Math.round((EIGHTEEN_SECOND_SPAWN - h.time) / TICK);
    // the solo defender's runners come by that tile, and its strat needs them unbumped
    if (ticksToSpawn > 0 && team) {
      yield* walkOffRunnerPaths(h, BY_HEALER_SPAWN, ticksToSpawn, guard);
    }
    // what each healer still needs by what it ate, since a feed under way when one stops can land a tick later
    const due = (id: number) => {
      const healer = h.game.healers.find((other) => other.id === id);
      if (healer === undefined) {
        // one not out yet needs all its food, and one gone needs none
        return id > healersOut(h) ? FIRST_CALL[id - 1]! : 0;
      }
      return healer.dying ? 0 : Math.max(0, FIRST_CALL[id - 1]! - healer.foodsEaten);
    };
    const feedLeft = (id: number, deadline: Deadline) => feed(id, due(id), deadline);
    yield* feedLeft(3, TO_SPAWN);
    yield* feedLeft(2, TO_SPAWN);
    yield* h.waitUntilTime(TO_SPAWN);
    // the last feeds leave time to run back beside the healer spawn for the 30s
    const lastFeed = () => THIRTY_SECOND_SPAWN - TICK * (Math.ceil(chebyshev(h.me.position, BY_HEALER_SPAWN) / 2) + 1);
    yield* feedLeft(3, lastFeed);
    yield* feedLeft(2, lastFeed);
    // an 18s poisoned late gets the food kept for the shield, so it dies by 42.0, and then there's no "sh" (user)
    const lateEighteen = () => outlivesWaveEnd(h, EIGHTEEN_SECOND, firstCall);
    const usedSpare = lateEighteen();
    while (lateEighteen() && h.me.count(firstCall) > due(2) && h.time < lastFeed() - TICK / 2) {
      yield* feed(EIGHTEEN_SECOND, 1, lastFeed);
    }
    // The shield isn't needed for 42.0, so without a spare food or the time for it there's no "sh" and the main keeps
    // fighting (user). The main reads it at 30.0.
    const shielding = !usedSpare && h.me.count(firstCall) - due(2) - due(3) > 0 && inTimeForShield(h);
    if (shielding) {
      h.chat("sh");
    }
    yield* walkOffRunnerPaths(h, BY_HEALER_SPAWN, undefined, guard);
    yield* h.waitUntilTime(THIRTY_SECOND_SPAWN);
    yield* h.waitUntil(() => h.game.healers.some(({ id }) => id === THIRTY_SECOND), Infinity);
    const secondCall = yield* feedThirtySecond(h, firstCall, shielding, guard);
    for (const { id } of h.game.healers) {
      while (outlivesWaveEnd(h, id, secondCall())) {
        yield* feedAroundRunners(h, id, 1, { ...guard, food: secondCall });
      }
    }
  },
});

// Feeds the 30s the first call's food with the shield on, and both other foods on the next two ticks: a guess's result
// shows only after the next click, so a wrong one is followed by the other at once (user). The rest follow what the
// 30s ate, or the heard call, without waiting for the defender (user). The 30s's total covers a first call food that
// didn't land, e.g. clicked on the tick the player arrived. Returns the new call's food reader.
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
    // without the shield, a guess at 30.0 would still meet the first call (user)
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

// The heard call once the defender calls, or else the new call's food as the healer's foods show it: a food that
// left the inventory as the healer ate is right, and one that left while it didn't is wrong. Read it every tick.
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

const OTHER_POISONS = (call: PoisonFood): PoisonFood[] =>
  (["poisoned-tofu", "poisoned-worms", "poisoned-meat"] as const).filter((food) => food !== call);

// The shield's food only lands on the 30s with the player beside its spawn a tick before the 30.0 feed, since a feed
// clicked on the arrival tick lands late. A feed still under way lands first, and the walk starts a tick later.
function inTimeForShield(h: HealerApi): boolean {
  const landingFeed = h.me.idle ? 0 : 1;
  const arrival = h.time + TICK * (h.previewLandings(h.clicks.walk(BY_HEALER_SPAWN)).length + landingFeed);
  return arrival <= LAST_ARRIVAL + TICK / 2;
}

function collectorBlocks(h: HealerApi): boolean {
  const [collector] = h.game.players("collector");
  return collector !== undefined && chebyshev(collector.position, RUNNER_SPAWN) <= COLLECTOR_BLOCKING;
}

function foodsEaten(h: HealerApi, healerId: number): number {
  return h.game.healers.find(({ id }) => id === healerId)?.foodsEaten ?? 0;
}

// a healer whose foods came late outlives the 42.0 end
function outlivesWaveEnd(h: HealerApi, healerId: number, call: PoisonFood): boolean {
  const healer = h.game.healers.find(({ id, dying }) => id === healerId && !dying);
  return healer !== undefined && h.me.count(call) > 0 && deathAfter(healer, 0, h.game.tick) > WAVE_END;
}
