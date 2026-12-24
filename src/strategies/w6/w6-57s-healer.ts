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
} from "ba-sim/utils/penance";
import { HEALER_DISPENSER, SPAWN_MEET } from "ba-sim/tiles";

// the column has no trap tiles, so the run north to restock passes the defender at the trap
const RESTOCK_LANE_X = 43;
const NORTH_EAST_OF_DISPENSER = tile(36, 16);
// passes (36, 26) at 42.0, for the click on the 36s
const NORTH_ALONG_THE_LANE = tile(36, 39);

const SIX_SECOND = 1;
const TWELVE_SECOND = 2;
const EIGHTEEN_SECOND = 3;
const TWENTY_FOUR_SECOND = 4;
const THIRTY_SIX_SECOND = 5;
const FORTY_TWO_SECOND = 6;
const SIX_SECOND_FOODS = 6;
const TWELVE_SECOND_FOODS = 5;
const EIGHTEEN_SECOND_FOODS = 3;
const TWENTY_FOUR_SECOND_FOODS = 4;
const THIRTY_SIX_SECOND_FOODS = 10;
const THIRTY_SIX_SECOND_FOODS_WITH_EGGS = 9;
const EIGHTEEN_SECOND_SPAWN = 18.0;
const TWENTY_FOUR_SECOND_SPAWN = 24.0;
// the first restock food lands 2 ticks after this, at 36.6, which leaves the takes done for the step at 38.4
const LATEST_DISPENSER_ARRIVAL = 35.4;
const FIRST_RESTOCK_CLICK = 34.8;
const LEAVE_THE_DISPENSER = 38.4;
// the 24s walks up to the player by then
const FIRST_TWENTY_FOUR_CLICK = 25.2;
// where the 42s walks up the lane to the player, 1 south of the 36s's lure tile
const BLOCK_THE_42S = tile(37, 34);
// a late player who reaches the block tile by then still stops the 42s there
const LATEST_BLOCK = 48.0;
// from the arrival at the dispenser to the 4th take
const TAKES_TIME = LEAVE_THE_DISPENSER - LATEST_DISPENSER_ARRIVAL;
// a later leave from the dispenser runs straight to the block tile, which beats the lure route from then
const LATEST_LURE_LEAVE = 40.2;
// the later end a late restock calls
const LATE_END_CALL = "60";
const ON_THE_36S = 42.0;
const SPAWN_WALKS_UP = 2 * TICK;

function runTicks(from: Tile, to: Tile): number {
  return Math.ceil(chebyshev(from, to) / 2);
}

// The tile beside the healer on the player's side, or the player's own tile when already beside it. A walk there takes
// a tick, so it goes by the healer's next tile.
function besideHealer(h: HealerApi, healerId: number): Tile {
  const me = h.me.position;
  const healer = h.game.healer(healerId);
  if (healer === undefined || chebyshev(me, healer.position) <= 1) {
    return me;
  }
  const at = healer.nextPosition;
  return tile(at.x + Math.sign(me.x - at.x), at.y + Math.sign(me.y - at.y));
}

// the last time the player can click to feed the healer and still run from beside it to the tile by the time
function feedThenLeaveBy(h: HealerApi, healerId: number, to: Tile, arriveBy: number): number {
  const from = besideHealer(h, healerId);
  return arriveBy - (runTicks(h.me.position, from) + runTicks(from, to)) * TICK;
}

// The player waits on the spawn meeting tile so the 24s walks up for a first food in its window. A click right after a
// step waits, so a walk there needs a spare tick.
function feedThenMeetTwentyFourBy(h: HealerApi, healerId: number): number {
  const walks = !sameTile(besideHealer(h, healerId), SPAWN_MEET);
  const lastClick = lastFreshSpawnClick(TWENTY_FOUR_SECOND_SPAWN);
  return feedThenLeaveBy(h, healerId, SPAWN_MEET, lastClick - (walks ? TICK : 0));
}

// a healer on the way north to the dispenser costs no time
function feedThenRestockBy(h: HealerApi, healerId: number, arriveBy = LATEST_DISPENSER_ARRIVAL): number {
  return feedThenLeaveBy(h, healerId, HEALER_DISPENSER, arriveBy);
}

// the latest arrival at the dispenser that leaves time for the takes and the run to the block tile
function latestLateArrival(): number {
  return LATEST_BLOCK - runTicks(HEALER_DISPENSER, BLOCK_THE_42S) * TICK - TAKES_TIME;
}

// each first call healer with the foods its code gives it
const CODE: readonly (readonly [healerId: number, foods: number])[] = [
  [SIX_SECOND, SIX_SECOND_FOODS],
  [TWELVE_SECOND, TWELVE_SECOND_FOODS],
  [EIGHTEEN_SECOND, EIGHTEEN_SECOND_FOODS],
  [TWENTY_FOUR_SECOND, TWENTY_FOUR_SECOND_FOODS],
];

// the healers short of their code's food, nearest first
function shortOfCode(h: HealerApi): (readonly [healerId: number, foods: number])[] {
  return CODE.filter(([id, foods]) => !hasDied(h, id) && foodsEaten(h, id) < foods).sort(
    ([a], [b]) => distanceTo(h, a) - distanceTo(h, b),
  );
}

// Feeds each healer short of the code once, nearest first, until its deadline passes. A late restock can feed the rest
// in any order, so the nearest goes first.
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

function* stock(h: HealerApi): ScriptSteps<PoisonFood> {
  yield* h.send(h.clicks.walk(HEALER_DISPENSER));
  return yield* stockFirstCall(h, 3);
}

// Food on the 6s and 12s kills them by 36.0 and 42.0, which brings out the 36s and 42s on time, so these come before the
// rest of the 18s's and 24s's.
function* feedSixAndTwelve(h: HealerApi, leaveBy: (healerId: number) => number): ScriptSteps {
  yield* feedWithOneClick(h, SIX_SECOND, SIX_SECOND_FOODS - foodsEaten(h, SIX_SECOND), {
    deadline: () => leaveBy(SIX_SECOND),
  });
  yield* feedWithOneClick(h, TWELVE_SECOND, TWELVE_SECOND_FOODS - foodsEaten(h, TWELVE_SECOND), {
    deadline: () => leaveBy(TWELVE_SECOND),
  });
}

// a first food lands in its window, then the last food at or after 21.0
function* feedEighteenSecond(h: HealerApi): ScriptSteps {
  const leaveBy = (healerId: number) => feedThenMeetTwentyFourBy(h, healerId);
  yield* feedWithOneClick(h, EIGHTEEN_SECOND, 1, { deadline: lastFreshSpawnClick(EIGHTEEN_SECOND_SPAWN) });
  yield* h.waitUntilTime(20.4);
  yield* feedWithOneClick(h, EIGHTEEN_SECOND, EIGHTEEN_SECOND_FOODS - foodsEaten(h, EIGHTEEN_SECOND), {
    deadline: () => leaveBy(EIGHTEEN_SECOND),
  });
  yield* feedSixAndTwelve(h, leaveBy);
  yield* h.send(h.clicks.walk(SPAWN_MEET));
}

function* feedTwentyFour(h: HealerApi, foods: number, leaveBy: (healerId: number) => number): ScriptSteps {
  yield* feedWithOneClick(h, TWENTY_FOUR_SECOND, foods - foodsEaten(h, TWENTY_FOUR_SECOND), {
    deadline: () => leaveBy(TWENTY_FOUR_SECOND),
  });
}

// A 6s or 12s short of the code costs more than the 24s's 4th food, so they come first.
function* feedRestOfCode(h: HealerApi, leaveBy: (healerId: number) => number): ScriptSteps {
  yield* feedSixAndTwelve(h, leaveBy);
  yield* feedTwentyFour(h, TWENTY_FOUR_SECOND_FOODS, leaveBy);
  yield* feedWithOneClick(h, EIGHTEEN_SECOND, EIGHTEEN_SECOND_FOODS - foodsEaten(h, EIGHTEEN_SECOND), {
    deadline: () => leaveBy(EIGHTEEN_SECOND),
  });
}

// A first food lands in its window, and the last at or after 27.0, which a 3rd food from the first click meets. Food
// still short of the code by the restock is worth a late restock. Returns whether the restock runs late for it.
function* feedTwentyFourSecond(h: HealerApi): ScriptSteps<boolean> {
  const onTime = (healerId: number) => feedThenRestockBy(h, healerId);
  yield* h.waitUntilTime(FIRST_TWENTY_FOUR_CLICK);
  yield* feedTwentyFour(h, TWENTY_FOUR_SECOND_FOODS - 1, onTime);
  yield* feedRestOfCode(h, onTime);
  const landed = yield* feedNearestFirst(h, (healerId) => feedThenRestockBy(h, healerId, latestLateArrival()));
  return landed > 0 && h.time + runTicks(h.me.position, HEALER_DISPENSER) * TICK > LATEST_DISPENSER_ARRIVAL;
}

function* feedFirstCall(h: HealerApi): ScriptSteps<boolean> {
  // the 18s walks up to the player, which allows a 5th food on the 6s at 18.6 from the block tile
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

// steps onto the lane as far north as it goes west, in whole ticks of running, so the run takes no longer
function* joinRestockLane(h: HealerApi): ScriptSteps {
  const { x, y } = h.me.position;
  const west = x - RESTOCK_LANE_X;
  if (west > 0) {
    yield* h.walkTo(tile(RESTOCK_LANE_X, y - 2 * Math.ceil(west / 2)));
  }
}

// tells the team the 18s or 24s missed its code's food, so the 42s or 48s comes late and the wave runs long
function callRp(h: HealerApi): void {
  if (
    foodsEaten(h, EIGHTEEN_SECOND) < EIGHTEEN_SECOND_FOODS ||
    foodsEaten(h, TWENTY_FOUR_SECOND) < TWENTY_FOUR_SECOND_FOODS
  ) {
    h.chat("rp");
  }
}

// Runs to the dispenser, destroying the other food on the way, for four takes and no Stock-Up. The destroy waits for the
// new call, since a main's shrink can hold the first call to 32.4. Clicks on the dispenser wait for each take, since a
// click on the tick one lands is lost.
function* restock(h: HealerApi, firstCall: PoisonFood): ScriptSteps {
  yield* joinRestockLane(h);
  yield* h.send(h.clicks.walk(HEALER_DISPENSER));
  yield* h.waitUntilTime(31.8);
  yield* h.waitUntil(() => h.heard !== null && h.heard !== firstCall, Infinity);
  yield* destroyOtherFood(h);
  yield* h.waitUntilTime(FIRST_RESTOCK_CLICK);
  yield* h.takePoison(yield* h.hearCall());
  for (let take = 0; take < 3; take++) {
    yield* h.send(h.clicks.takePoison(yield* h.hearCall()));
  }
}

function fortyTwoArrivesNextTick(h: HealerApi): boolean {
  const healer = h.game.healer(FORTY_TWO_SECOND);
  const { x, y } = h.me.position;
  return healer !== undefined && Math.abs(healer.nextPosition.x - x) + Math.abs(healer.nextPosition.y - y) === 1;
}

// Loaded eggs will deal the 3 damage that saves a food during the cape, before they could show as hits on the 36s.
function thirtySixFoods(h: HealerApi): number {
  const loaded = h.game.eggsLoaded("red") + h.game.eggsLoaded("green");
  return loaded > 0 ? THIRTY_SIX_SECOND_FOODS_WITH_EGGS : THIRTY_SIX_SECOND_FOODS;
}

// A first food on the 42s as the main brings it up to the player starts its poison early, and each is in reach from the
// same tile. Eggs and poison finish the 36s after its last food, so the rest go on the 42s.
function* spamLastHealers(h: HealerApi): ScriptSteps {
  yield* feedWithOneClick(h, THIRTY_SIX_SECOND, thirtySixFoods(h), {
    deadline: () => (fortyTwoArrivesNextTick(h) ? 0 : Infinity),
  });
  yield* feedWithOneClick(h, FORTY_TWO_SECOND, 1);
  yield* feedWithOneClick(h, THIRTY_SIX_SECOND, thirtySixFoods(h) - foodsEaten(h, THIRTY_SIX_SECOND));
  yield* feedWithOneClick(h, FORTY_TWO_SECOND, Infinity);
}

function* lureTheThirtySix(h: HealerApi): ScriptSteps {
  yield* h.waitUntilTime(LEAVE_THE_DISPENSER);
  yield* h.send(h.clicks.walk(NORTH_EAST_OF_DISPENSER));
  yield* h.send(h.clicks.walk(NORTH_ALONG_THE_LANE));
  yield* h.waitUntilTime(ON_THE_36S);
}

/**
 * The healer's half of the 57s wave 6, with the code 6-5-3(21)-4(27) // 0-0-0-0-spam-spam. The step 1 north-east of the
 * dispenser at 38.4 times the run north. A click on the 36s at 42.0 aims at the tile south of it, (37, 34). The 36s walks
 * past on its way to (37, 33), so the player arrives 1 north of it, and the first food lands at 45.0. After a late
 * restock, the player runs straight to that tile instead.
 */
export default healerScript({
  id: "w6-57s-healer",
  name: "57s healer",
  role: "healer",
  waves: [6],
  formats: ["DuoAtt"],
  codes: [{ text: "W6 3x (36 42)\n6 5 3(21) 4(27)\n4x restock\n0 0 0 0 spam spam", end: 57.0 }],
  *run(h) {
    h.keepCalling();
    const firstCall = yield* stock(h);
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
