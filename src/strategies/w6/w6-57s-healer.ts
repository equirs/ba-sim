import { chebyshev, healerScript, TICK, tile, type HealerApi, type PoisonFood, type ScriptSteps } from "ba-sim";
import {
  destroyOtherFood,
  feedWithOneClick,
  foodsEaten,
  killLeftovers,
  lastFreshSpawnClick,
  leaveForFreshSpawn,
  soonest,
} from "ba-sim/strats";
import { HEALER_DISPENSER } from "ba-sim/tiles";

// the column has no trap tiles, so the run north to restock passes the defender at the trap (user)
const RESTOCK_LANE_X = 43;
const NORTH_EAST_OF_DISPENSER = tile(36, 16);
const AWAIT_SIX_SECOND = tile(46, 38);
const SPAWN_APPROACH = tile(45, 41);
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
const ON_THE_36S = 42.0;
const SPAWN_WALKS_UP = 2 * TICK;

// the last time the player can click to leave and still reach the dispenser by the latest arrival, at 2 tiles a tick
function leaveForRestockBy(h: HealerApi): number {
  return LATEST_DISPENSER_ARRIVAL - Math.ceil(chebyshev(h.me.position, HEALER_DISPENSER) / 2) * TICK;
}

function* stockFirstCall(h: HealerApi): ScriptSteps<PoisonFood> {
  yield* h.send(h.clicks.walk(HEALER_DISPENSER));
  yield* h.waitUntilTime(1.2);
  const food = yield* h.hearCall();
  yield* h.send(h.clicks.takePoison(food));
  yield* h.waitUntilTime(2.4);
  yield* h.send(h.clicks.takePoison(food));
  yield* h.send(h.clicks.takePoison(food));
  yield* h.send(h.clicks.stockPoison());
  yield* h.send(h.clicks.walk(AWAIT_SIX_SECOND));
  return food;
}

// Food on the 6s and 12s kills them by 36.0 and 42.0, which brings out the 36s and 42s on time, so these come before the
// rest of the 18s's and 24s's.
function* feedSixAndTwelve(h: HealerApi, leaveBy: () => number): ScriptSteps {
  yield* feedWithOneClick(h, SIX_SECOND, SIX_SECOND_FOODS - foodsEaten(h, SIX_SECOND), { deadline: leaveBy });
  yield* feedWithOneClick(h, TWELVE_SECOND, TWELVE_SECOND_FOODS - foodsEaten(h, TWELVE_SECOND), { deadline: leaveBy });
}

// a first food lands in its window, then the last food at or after 21.0
function* feedEighteenSecond(h: HealerApi): ScriptSteps {
  const leaveForTwentyFour = soonest(() => leaveForFreshSpawn(h, TWENTY_FOUR_SECOND, TWENTY_FOUR_SECOND_SPAWN));
  yield* feedWithOneClick(h, EIGHTEEN_SECOND, 1, { deadline: lastFreshSpawnClick(EIGHTEEN_SECOND_SPAWN) });
  yield* h.waitUntilTime(20.4);
  yield* feedWithOneClick(h, EIGHTEEN_SECOND, EIGHTEEN_SECOND_FOODS - foodsEaten(h, EIGHTEEN_SECOND), {
    deadline: leaveForTwentyFour,
  });
  yield* feedSixAndTwelve(h, leaveForTwentyFour);
  yield* h.send(h.clicks.walk(SPAWN_APPROACH));
}

// a first food lands in its window, and the last at or after 27.0
function* feedTwentyFourSecond(h: HealerApi): ScriptSteps {
  const leaveBy = () => leaveForRestockBy(h);
  yield* h.waitUntilTime(25.2);
  yield* feedWithOneClick(h, TWENTY_FOUR_SECOND, TWENTY_FOUR_SECOND_FOODS, { deadline: leaveBy });
  yield* feedSixAndTwelve(h, leaveBy);
  yield* feedWithOneClick(h, EIGHTEEN_SECOND, EIGHTEEN_SECOND_FOODS - foodsEaten(h, EIGHTEEN_SECOND), {
    deadline: leaveBy,
  });
}

function* feedFirstCall(h: HealerApi): ScriptSteps {
  // the 18s walks up to the player, which allows a 5th food on the 6s at 18.6 from the block tile
  const leaveForEighteen = soonest(
    () => leaveForFreshSpawn(h, EIGHTEEN_SECOND, EIGHTEEN_SECOND_SPAWN) + SPAWN_WALKS_UP,
  );
  yield* h.waitUntilTime(10.8);
  yield* feedWithOneClick(h, SIX_SECOND, 3, { deadline: 13.2 });
  yield* feedWithOneClick(h, TWELVE_SECOND, TWELVE_SECOND_FOODS, {
    deadline: () => Math.min(16.8, leaveForEighteen()),
  });
  yield* feedWithOneClick(h, SIX_SECOND, 5 - foodsEaten(h, SIX_SECOND), {
    deadline: () => Math.min(18.6, leaveForEighteen()),
  });
  yield* h.send(h.clicks.walk(SPAWN_APPROACH));
  yield* feedEighteenSecond(h);
  yield* feedTwentyFourSecond(h);
}

// steps onto the lane as far north as it goes west, in whole ticks of running, so the run takes no longer
function* joinRestockLane(h: HealerApi): ScriptSteps {
  const { x, y } = h.me.position;
  const west = x - RESTOCK_LANE_X;
  if (west > 0) {
    yield* h.walkTo(tile(RESTOCK_LANE_X, y - 2 * Math.ceil(west / 2)));
  }
}

// tells the team the 18s or 24s missed its code's food, so the 42s or 48s comes late and the wave runs long (user)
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

/**
 * The healer's half of the 57s wave 6, with the code 6-5-3(21)-4(27) // 0-0-0-0-spam-spam. The step 1 north-east of the
 * dispenser at 38.4 times the run north. A click on the 36s at 42.0 aims at the tile south of it, (37, 34). The 36s walks
 * past on its way to (37, 33), so the player arrives 1 north of it, and the first food lands at 45.0.
 */
export default healerScript({
  id: "w6-57s-healer",
  name: "W6 57s healer",
  role: "healer",
  waves: [6],
  codes: [{ text: "W6 3x (36 42)\n6 5 3(21) 4(27)\n4x restock\n0 0 0 0 spam spam", end: 57.0 }],
  *run(h) {
    h.keepCalling();
    const firstCall = yield* stockFirstCall(h);
    yield* feedFirstCall(h);
    callRp(h);
    yield* restock(h, firstCall);
    yield* h.waitUntilTime(LEAVE_THE_DISPENSER);
    yield* h.send(h.clicks.walk(NORTH_EAST_OF_DISPENSER));
    yield* h.send(h.clicks.walk(NORTH_ALONG_THE_LANE));
    yield* h.waitUntilTime(ON_THE_36S);
    yield* spamLastHealers(h);
    yield* killLeftovers(h);
  },
});
