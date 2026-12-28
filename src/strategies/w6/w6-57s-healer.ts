import { healerScript, tile, type HealerApi, type PoisonFood, type ScriptSteps, type Tile } from "ba-sim";
import { chebyshev, sameTile, TICK } from "ba-sim/utils/basics";
import {
  destroyOtherFood,
  feedWithOneClick,
  finishHealers,
  headForSpawn,
  meetSix,
  stockFirstCall,
} from "ba-sim/utils/healer";
import {
  distanceTo,
  foodsEaten,
  hasDied,
  lastFreshSpawnClick,
  leaveForFreshSpawn,
  soonest,
  expectFood,
} from "ba-sim/utils/penance";
import { HEALER_DISPENSER, SPAWN_MEET } from "ba-sim/tiles";
import { W6_57S_FOODS } from "ba-sim/presets";
// 42s walks up the lane to you here, 1s of the 36s's lure tile
const BLOCK_THE_42S = tile(37, 34);
// if you leave the dispenser later than this, run straight to the block tile, it's faster than the lure route
const LATEST_LURE_LEAVE = 40.2;
// call this end if the restock is late
const LATE_END_CALL = "60";

/**
 * 6-5-3(21)-4(27) // 0-0-0-0-spam-spam.
 * Step 1ne of the dispenser at 38.4 to time the run north. Click the 36s at 42.0, it walks past while you end up 1n of
 * it, first food lands at 45.0. If the restock was late, run straight to (37,34) instead.
 */
export default healerScript({
  id: "w6-57s-healer",
  name: "57s healer",
  role: "healer",
  waves: [6],
  formats: ["DuoAtt"],
  codes: [{ text: "W6 3x (36 42)\n6 5 3(21) 4(27)\n4x restock\n0 0 0 0 spam spam", end: 57.0 }],
  *run(h) {
    expectFood(h, W6_57S_FOODS);
    h.keepCalling();
    const firstCall = yield* stockFirstCall(h, 3);
    if (yield* feedFirstCall(h)) {
      h.chat(LATE_END_CALL);
    }
    callRp(h);
    yield* restock(h, firstCall);
    if (h.time <= LATEST_LURE_LEAVE) {
      yield* lureTheThirtySix(h);
    } else {
      yield* h.walkTo(BLOCK_THE_42S);
    }
    yield* spamLastHealers(h);
    yield* finishHealers(h);
  },
});

const [SIX_SECOND, TWELVE_SECOND, EIGHTEEN_SECOND, TWENTY_FOUR_SECOND, THIRTY_SIX_SECOND, FORTY_TWO_SECOND] = [
  1, 2, 3, 4, 5, 6,
];
const TWELVE_SECOND_FOODS = 5;
const EIGHTEEN_SECOND_SPAWN = 18.0;
const SPAWN_WALKS_UP = 2 * TICK;

function* feedFirstCall(h: HealerApi): ScriptSteps<boolean> {
  // 18s walks up to you, so you can get a 5th food on the 6s at 18.6 from the block tile
  const leaveForEighteen = soonest(
    () => leaveForFreshSpawn(h, EIGHTEEN_SECOND, EIGHTEEN_SECOND_SPAWN) + SPAWN_WALKS_UP,
  );
  yield* meetSix(h, 13.2);
  yield* feedWithOneClick(h, SIX_SECOND, 3 - foodsEaten(h, SIX_SECOND), { deadline: 13.2 });
  yield* feedWithOneClick(h, TWELVE_SECOND, TWELVE_SECOND_FOODS, {
    deadline: () => Math.min(16.8, leaveForEighteen()),
  });
  yield* feedWithOneClick(h, SIX_SECOND, 5 - foodsEaten(h, SIX_SECOND), {
    deadline: () => Math.min(18.6, leaveForEighteen()),
  });
  yield* headForSpawn(h, EIGHTEEN_SECOND, SPAWN_MEET);
  yield* feedEighteenSecond(h);
  return yield* feedTwentyFourSecond(h);
}

const EIGHTEEN_SECOND_FOODS = 3;

// first food lands in its window, last food at or after 21.0
function* feedEighteenSecond(h: HealerApi): ScriptSteps {
  const leaveBy = (healerId: number) => feedThenMeetTwentyFourBy(h, healerId);
  yield* feedWithOneClick(h, EIGHTEEN_SECOND, 1, { deadline: lastFreshSpawnClick(EIGHTEEN_SECOND_SPAWN) });
  yield* h.waitUntilTime(20.4);
  yield* feedWithOneClick(h, EIGHTEEN_SECOND, EIGHTEEN_SECOND_FOODS - foodsEaten(h, EIGHTEEN_SECOND), {
    deadline: () => leaveBy(EIGHTEEN_SECOND),
  });
  yield* feedSixAndTwelve(h, leaveBy);
  yield* h.startWalking(SPAWN_MEET);
}

const SIX_SECOND_FOODS = 6;

// 6s and 12s must die by 36.0 and 42.0 for the 36s and 42s to spawn on time, so feed them before finishing the 18s and
// 24s
function* feedSixAndTwelve(h: HealerApi, leaveBy: (healerId: number) => number): ScriptSteps {
  yield* feedWithOneClick(h, SIX_SECOND, SIX_SECOND_FOODS - foodsEaten(h, SIX_SECOND), {
    deadline: () => leaveBy(SIX_SECOND),
  });
  yield* feedWithOneClick(h, TWELVE_SECOND, TWELVE_SECOND_FOODS - foodsEaten(h, TWELVE_SECOND), {
    deadline: () => leaveBy(TWELVE_SECOND),
  });
}

const TWENTY_FOUR_SECOND_SPAWN = 24.0;

// Wait on the meet tile so the 24s walks up to you for its first food. Clicking right after a step is delayed, so leave
// a spare tick to walk there.
function feedThenMeetTwentyFourBy(h: HealerApi, healerId: number): number {
  const walks = !sameTile(besideHealer(h, healerId), SPAWN_MEET);
  const lastClick = lastFreshSpawnClick(TWENTY_FOUR_SECOND_SPAWN);
  return feedThenLeaveBy(h, healerId, SPAWN_MEET, lastClick - (walks ? TICK : 0));
}

// tile beside the healer on your side, or your own tile if you're already next to it. walking there takes a tick, so go
// by its next tile
function besideHealer(h: HealerApi, healerId: number): Tile {
  const me = h.me.position;
  const healer = h.game.healer(healerId);
  if (healer === undefined || chebyshev(me, healer.position) <= 1) {
    return me;
  }
  const at = healer.nextPosition;
  return tile(at.x + Math.sign(me.x - at.x), at.y + Math.sign(me.y - at.y));
}

// last time you can feed the healer and still make it to the tile in time
function feedThenLeaveBy(h: HealerApi, healerId: number, to: Tile, arriveBy: number): number {
  const from = besideHealer(h, healerId);
  return arriveBy - (runTicks(h.me.position, from) + runTicks(from, to)) * TICK;
}

function runTicks(from: Tile, to: Tile): number {
  return Math.ceil(chebyshev(from, to) / 2);
}

const TWENTY_FOUR_SECOND_FOODS = 4;
// first restock food lands 2 ticks after this at 36.6, so takes are done for the step at 38.4
const LATEST_DISPENSER_ARRIVAL = 35.4;
// 24s walks up to you by now
const FIRST_TWENTY_FOUR_CLICK = 25.2;

// First food lands in its window, last at or after 27.0. If it's still short by the restock, it's worth restocking
// late. Returns whether you will.
function* feedTwentyFourSecond(h: HealerApi): ScriptSteps<boolean> {
  const onTime = (healerId: number) => feedThenRestockBy(h, healerId);
  yield* h.waitUntilTime(FIRST_TWENTY_FOUR_CLICK);
  yield* feedTwentyFour(h, TWENTY_FOUR_SECOND_FOODS - 1, onTime);
  yield* feedRestOfCode(h, onTime);
  const landed = yield* feedNearestFirst(h, (healerId) => feedThenRestockBy(h, healerId, latestLateArrival()));
  return landed > 0 && h.time + runTicks(h.me.position, HEALER_DISPENSER) * TICK > LATEST_DISPENSER_ARRIVAL;
}

function* feedTwentyFour(h: HealerApi, foods: number, leaveBy: (healerId: number) => number): ScriptSteps {
  yield* feedWithOneClick(h, TWENTY_FOUR_SECOND, foods - foodsEaten(h, TWENTY_FOUR_SECOND), {
    deadline: () => leaveBy(TWENTY_FOUR_SECOND),
  });
}

// a short 6s or 12s costs more than the 24s's 4th food, so feed those first
function* feedRestOfCode(h: HealerApi, leaveBy: (healerId: number) => number): ScriptSteps {
  yield* feedSixAndTwelve(h, leaveBy);
  yield* feedTwentyFour(h, TWENTY_FOUR_SECOND_FOODS, leaveBy);
  yield* feedWithOneClick(h, EIGHTEEN_SECOND, EIGHTEEN_SECOND_FOODS - foodsEaten(h, EIGHTEEN_SECOND), {
    deadline: () => leaveBy(EIGHTEEN_SECOND),
  });
}

// Feed each healer that's short once, nearest first, until its deadline. Order doesn't matter if the restock is late
// anyway.
function* feedNearestFirst(h: HealerApi, leaveBy: (healerId: number) => number): ScriptSteps<number> {
  const tried = new Set<number>();
  let landed = 0;
  for (;;) {
    const next = shortOfCode(h).find(([id]) => !tried.has(id));
    if (next === undefined) {
      return landed;
    }
    const [id, foods] = next;
    tried.add(id);
    landed += yield* feedWithOneClick(h, id, foods - foodsEaten(h, id), { deadline: () => leaveBy(id) });
  }
}

// first call healers and their foods
const CODE: readonly (readonly [healerId: number, foods: number])[] = [
  [SIX_SECOND, SIX_SECOND_FOODS],
  [TWELVE_SECOND, TWELVE_SECOND_FOODS],
  [EIGHTEEN_SECOND, EIGHTEEN_SECOND_FOODS],
  [TWENTY_FOUR_SECOND, TWENTY_FOUR_SECOND_FOODS],
];

// healers still short of the code, nearest first
function shortOfCode(h: HealerApi): (readonly [healerId: number, foods: number])[] {
  return CODE.filter(([id, foods]) => !hasDied(h, id) && foodsEaten(h, id) < foods).sort(
    ([a], [b]) => distanceTo(h, a) - distanceTo(h, b),
  );
}

// feeding on the way north to the dispenser costs no time
function feedThenRestockBy(h: HealerApi, healerId: number, arriveBy = LATEST_DISPENSER_ARRIVAL): number {
  return feedThenLeaveBy(h, healerId, HEALER_DISPENSER, arriveBy);
}

const LEAVE_THE_DISPENSER = 38.4;
// even if you're late, reaching the block tile by now still stops the 42s
const LATEST_BLOCK = 48.0;
// from arriving at the dispenser to the 4th take
const TAKES_TIME = LEAVE_THE_DISPENSER - LATEST_DISPENSER_ARRIVAL;

// latest arrival that leaves time for takes and the run to the block tile
function latestLateArrival(): number {
  return LATEST_BLOCK - runTicks(HEALER_DISPENSER, BLOCK_THE_42S) * TICK - TAKES_TIME;
}

// tell the team the 18s or 24s is short, so the 42s or 48s comes late and the wave runs long
function callRp(h: HealerApi): void {
  if (
    foodsEaten(h, EIGHTEEN_SECOND) < EIGHTEEN_SECOND_FOODS ||
    foodsEaten(h, TWENTY_FOUR_SECOND) < TWENTY_FOUR_SECOND_FOODS
  ) {
    h.chat("rp");
  }
}

const FIRST_RESTOCK_CLICK = 34.8;

// Run to the dispenser, destroy the other food on the way, take 4 times, no stock. Wait for the new call to destroy, a
// shrink can hold the first one until 32.4. Clicks are lost on the tick a take lands, so wait for each one.
function* restock(h: HealerApi, firstCall: PoisonFood): ScriptSteps {
  yield* joinRestockLane(h);
  yield* h.startWalking(HEALER_DISPENSER);
  yield* h.waitUntilTime(31.8);
  yield* h.waitUntil(() => h.heard !== null && h.heard !== firstCall, Infinity);
  yield* destroyOtherFood(h);
  yield* h.waitUntilTime(FIRST_RESTOCK_CLICK);
  yield* h.takePoison(yield* h.hearCall());
  for (let take = 0; take < 3; take++) {
    yield* h.send(h.clicks.takePoison(yield* h.hearCall()));
  }
}

// no trap tiles on this column, so you run past the def at the trap
const RESTOCK_LANE_X = 43;

// get onto the lane without adding any run ticks
function* joinRestockLane(h: HealerApi): ScriptSteps {
  const { x, y } = h.me.position;
  const west = x - RESTOCK_LANE_X;
  if (west > 0) {
    yield* h.walkTo(tile(RESTOCK_LANE_X, y - 2 * Math.ceil(west / 2)));
  }
}

const NORTH_EAST_OF_DISPENSER = tile(36, 16);
// pass (36,26) at 42.0 so you can click the 36s
const NORTH_ALONG_THE_LANE = tile(36, 39);
const ON_THE_36S = 42.0;

function* lureTheThirtySix(h: HealerApi): ScriptSteps {
  yield* h.waitUntilTime(LEAVE_THE_DISPENSER);
  yield* h.startWalking(NORTH_EAST_OF_DISPENSER);
  yield* h.startWalking(NORTH_ALONG_THE_LANE);
  yield* h.waitUntilTime(ON_THE_36S);
}

// Get a first food on the 42s as the main brings it up to start its poison early. Eggs and poison finish the 36s after
// its last food, so spam the rest on the 42s.
function* spamLastHealers(h: HealerApi): ScriptSteps {
  yield* feedWithOneClick(h, THIRTY_SIX_SECOND, thirtySixFoods(h), {
    deadline: () => (fortyTwoArrivesNextTick(h) ? 0 : Infinity),
  });
  yield* feedWithOneClick(h, FORTY_TWO_SECOND, 1);
  yield* feedWithOneClick(h, THIRTY_SIX_SECOND, thirtySixFoods(h) - foodsEaten(h, THIRTY_SIX_SECOND));
  yield* feedWithOneClick(h, FORTY_TWO_SECOND, Infinity);
}

const THIRTY_SIX_SECOND_FOODS = 10;
const THIRTY_SIX_SECOND_FOODS_WITH_EGGS = 9;

// loaded eggs will do 3 damage during the cape, which saves a food. you won't see the hits in time, so assume it
function thirtySixFoods(h: HealerApi): number {
  const loaded = h.game.eggsLoaded("red") + h.game.eggsLoaded("green");
  return loaded > 0 ? THIRTY_SIX_SECOND_FOODS_WITH_EGGS : THIRTY_SIX_SECOND_FOODS;
}

function fortyTwoArrivesNextTick(h: HealerApi): boolean {
  const healer = h.game.healer(FORTY_TWO_SECOND);
  const { x, y } = h.me.position;
  return healer !== undefined && Math.abs(healer.nextPosition.x - x) + Math.abs(healer.nextPosition.y - y) === 1;
}
