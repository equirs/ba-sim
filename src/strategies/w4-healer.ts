import { chebyshev, healerScript, tile, type HealerApi, type PoisonFood } from "ba-sim";
import {
  deathAfter,
  feedAroundRunners,
  healersOut,
  walkOffRunnerPaths,
  type Deadline,
  type RunnerGuard,
} from "ba-sim/strats";
import { HEALER_DISPENSER } from "ba-sim/tiles";

// from the user's recordings
const TAKE = 1.2;
const STOCK = 2.4;
const LEAVE = 3.0;
const BY_TRAP = tile(46, 38);
const FEED_SIXES = 9.0;
const EIGHTEEN_SECOND_SPAWN = 18.0;
const TO_SPAWN = 23.4;
const BY_HEALER_SPAWN = tile(43, 44);
// the chat call for the main's 1-tick stall at 30.0, which keeps the first call for a food on the 30s healer (user)
const ASK_FOR_SHIELD = 24.0;
const THIRTY_SECOND_SPAWN = 30.0;
const FIRST_CALL_ENDS = 30.0;
const THIRTY_SECOND = 4;
const TICK = 0.6;
const WAVE_END = Math.round(42.0 / TICK);
const POISONS: readonly PoisonFood[] = ["poisoned-tofu", "poisoned-worms", "poisoned-meat"];

// an east first runner passes without the healer needing to step aside, so feeding the 12s goes on (user)
const GUARD: RunnerGuard = { ignore: ({ id, freeMovements }) => id === 1 && freeMovements[0] === "east" };

// foods per healer by spawn order in the first call, then the second call's on the 30s healer (user)
const FIRST_CALL = [2, 5, 4];
const SECOND_CALL = 6;

/**
 * Takes 5 of the first call's food and stocks once, on time. Feeds 2-5-4 from the recorded spots, calls "sh" in chat
 * for the main's 1-tick stall at 30.0, then feeds the 30s healer the first call's food as it spawns and both other
 * foods on the next two ticks, so one of them answers the new call, then 6 more of it. Never bumps a runner.
 */
export default healerScript({
  id: "w4-healer",
  name: "Standard",
  role: "healer",
  waves: [4],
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
    const feed = (healerId: number, foods = FIRST_CALL[healerId - 1]!, deadline: Deadline = FIRST_CALL_ENDS) =>
      feedAroundRunners(h, healerId, foods, { deadline, ...GUARD });
    yield* feed(1);
    // the 18s healer gets its poison as it spawns, from wherever the healer is, and any 12s food left waits until after
    // (user)
    yield* feed(2, FIRST_CALL[1], EIGHTEEN_SECOND_SPAWN);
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
    // the main must see the call before 30.0, so it goes out whatever food is left, unless a fix took the food the 30s
    // healer would get (user)
    yield* h.waitUntilTime(ASK_FOR_SHIELD);
    const spare = () => h.me.count(firstCall) - due(2) - due(3);
    const shielding = spare() > 0;
    if (shielding) {
      h.chat("sh");
    }
    // the last feeds leave time to run back beside the healer spawn for the 30s
    const lastFeed = () => THIRTY_SECOND_SPAWN - TICK * (Math.ceil(chebyshev(h.me.position, BY_HEALER_SPAWN) / 2) + 1);
    yield* feedLeft(3, lastFeed);
    yield* feedLeft(2, lastFeed);
    yield* walkOffRunnerPaths(h, BY_HEALER_SPAWN, undefined, GUARD);
    yield* h.waitUntilTime(THIRTY_SECOND_SPAWN);
    yield* h.waitUntil(() => h.game.healers.some(({ id }) => id === THIRTY_SECOND), Infinity);
    const firstCallFood = shielding && h.heard === firstCall && h.me.count(firstCall) > 0;
    if (firstCallFood) {
      yield* h.send(h.clicks.feed(THIRTY_SECOND, firstCall));
    }
    // both other foods on the next two ticks, so one answers the new call (user)
    for (const guess of POISONS.filter((food) => food !== firstCall)) {
      yield* h.send(h.clicks.feed(THIRTY_SECOND, guess));
    }
    yield* h.waitUntil(() => h.heard !== null && h.heard !== firstCall, Infinity);
    const secondCall = h.heard!;
    yield* feedAroundRunners(h, THIRTY_SECOND, firstCallFood ? SECOND_CALL : SECOND_CALL + 1, GUARD);
    for (const { id } of h.game.healers) {
      while (outlivesWaveEnd(h, id, secondCall)) {
        yield* feedAroundRunners(h, id, 1, GUARD);
      }
    }
  },
});

// a healer whose foods came late outlives the 42.0 end
function outlivesWaveEnd(h: HealerApi, healerId: number, call: PoisonFood): boolean {
  const healer = h.game.healers.find(({ id, dying }) => id === healerId && !dying);
  return healer !== undefined && h.me.count(call) > 0 && deathAfter(healer, 0, h.game.tick) > WAVE_END;
}
