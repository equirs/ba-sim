import { healerScript, TICK, tile, waveTick, type HealerApi, type PoisonFood, type ScriptSteps } from "ba-sim";
import {
  bringOutReserves,
  destroyOtherFood,
  destroyVial,
  eachTick,
  feedAroundRunners,
  feedNear,
  feedOnceOut,
  feedUpTo,
  foodsOwed,
  killLateHealers,
  poisonTracker,
  restockCalledFood,
  spamTenReserves,
  stockFirstCall,
  waitForNewCall,
  type PoisonTracker,
  type ReserveGoal,
  type RunnerGuard,
  type TenSpam,
  stepAsideFromRunners,
} from "ba-sim/strats";
import { HEALER_DISPENSER } from "ba-sim/tiles";

const SIX = 1;
const TWELVE = 2;
const EIGHTEEN = 3;
const TWENTY_FOUR = 4;
const FORTY_TWO = 5;
const FORTY_EIGHT = 6;
const FIFTY_FOUR = 7;
// on the way from the dispenser to the spawn, then beside it, where the 6s picks the player (recording)
const ON_THE_WAY = tile(44, 38);
const TO_THE_SIX = 9.0;
const NEAR_SPAWN = tile(39, 46);
// the 6s's first food lands at 12.6 in this code (user)
const SIX_FIRST_BY = 12.0;
const TWELVE_EARLY_FOODS = 3;
// the player blocks the 18s at the cave every time, even with only 2 or 3 foods on the 12s (user)
const LEAVE_FOR_EIGHTEEN = 16.2;
const AT_THE_CAVE = tile(37, 46);
const EIGHTEEN_FOODS = 6;
// before the 24s spawns at 24.0
const BEFORE_TWENTY_FOUR = 23.4;
// the 6s's rp once the 18s's foods are in, before the 24s spawns, when it is close (user)
const SIX_RP_REACH = 4;
const SIX_FOODS = 3;
const TWENTY_FOUR_FIRST_BY = 25.8;
const SIX_LAST_BY = 28.2;
const TWELVE_FOODS = 5;
// south after the first call, so the 24s runs south as the call changes (user)
const SOUTH = tile(39, 38);
const FIRST_CALL_ENDS = 30.6;
const CATCH_UP_REACH = 8;
const TWENTY_FOUR_FOODS = 3;
const SECOND_CALL_REACH = 8;
const LEAVE_FOR_RESTOCK = 33.6;
// a rescue for a reserve's spawn may hold the restock until then
const LATEST_RESTOCK = 37.2;
const FULL_INVENTORY = 27;
// the last take's landing from which the healer player calls the later end
const LATE_RESTOCK = 46.8;
const LATE_RESTOCK_CALL = "72+";
// the 12s's, 18s's and 6s's deaths bring out the 42s, 48s and 54s on time
const RESERVES: ReserveGoal = {
  cap: 4,
  spawnOn: { [FORTY_TWO]: waveTick(42.0), [FORTY_EIGHT]: waveTick(48.0), [FIFTY_FOUR]: waveTick(54.0) },
  code: { [SIX]: 0, [TWELVE]: 0, [EIGHTEEN]: 0 },
};
// the 54s picks a target a tick after it spawns, and a missing reserve comes at 60.0 (user)
const SPAM: TenSpam = {
  first: FORTY_TWO,
  last: FIFTY_FOUR,
  // the 54s may go 2 short of its 10 (user's recording: 8)
  spared: 2,
  codeFoods: { [FORTY_TWO]: 8, [FORTY_EIGHT]: 8, [FIFTY_FOUR]: 10 },
  lastPicked: 54.6,
  lateCall: "60sp",
  finishFirst: false,
  stepOntoFirst: true,
  tagFrom: 0,
  meetLastOn: null,
};
// in the second call, the 24s stands in for a healer gone off, e.g. a 6s that roamed away after its first food
const SECOND_CALL_RESERVES: ReserveGoal = {
  ...RESERVES,
  code: { ...RESERVES.code, [TWENTY_FOUR]: 0 },
  standIn: TWENTY_FOUR,
};
// a 6s short of its foods gets more, so it dies by 54.0 for the 54s
const SIX_BY_FIFTY_FOUR: ReserveGoal = { ...RESERVES, code: { [SIX]: 0 } };

/**
 * The healer's half of W10 X, with the code 3(24.6) 5(27) 6 1/2 // 0 0 0 2/1 // full restock // 0 0 0 0 8 8 10. Takes the
 * first call twice and stocks up, blocks the 18s at the cave, then restocks 27 of the second call's food and spams the
 * 42s, 48s and 54s by the cannon during the main's cape stall.
 */
export default healerScript({
  id: "w10-x-69s-healer",
  name: "W10 X 69s healer",
  role: "healer",
  waves: [10],
  codes: [{ text: "W10 2x (42 48 54)\n3(24.6) 5(27) 6 1/2\n0 0 0 2/1\nfull restock (27)\n0 0 0 0 8 8 10", end: 69.0 }],
  *run(h) {
    h.keepCalling();
    const tracker = poisonTracker();
    yield* eachTick(() => tracker.update(h.game.tick, h.game.healers), play(h, tracker));
  },
});

function* play(h: HealerApi, tracker: PoisonTracker): ScriptSteps {
  yield* h.send(h.clicks.walk(HEALER_DISPENSER));
  const firstCall = yield* stockFirstCall(h, 2);
  yield* feedFirstCall(h, tracker);
  yield* feedSecondCall(h, firstCall, tracker);
  yield* restock(h);
  yield* spamTenReserves(h, SPAM);
  yield* killLateHealers(h);
}

// Feeds the first call, 3(24.6) 5(27) 6 1/2
function* feedFirstCall(h: HealerApi, tracker: PoisonTracker): ScriptSteps {
  yield* h.send(h.clicks.walk(ON_THE_WAY));
  yield* h.waitUntilTime(TO_THE_SIX);
  yield* h.send(h.clicks.walk(NEAR_SPAWN));
  yield* feedUpTo(h, SIX, 1, { deadline: SIX_FIRST_BY });
  yield* feedSparingRunnerTwo(h, TWELVE, TWELVE_EARLY_FOODS, LEAVE_FOR_EIGHTEEN);
  yield* h.send(h.clicks.walk(AT_THE_CAVE));
  yield* feedSparingRunnerTwo(h, EIGHTEEN, EIGHTEEN_FOODS, BEFORE_TWENTY_FOUR);
  yield* feedNear(h, SIX, foodsOwed(h, SIX, 2), { deadline: BEFORE_TWENTY_FOUR, reach: SIX_RP_REACH, direct: true });
  yield* h.send(h.clicks.walk(AT_THE_CAVE));
  yield* feedOnceOut(h, TWENTY_FOUR, 1, { deadline: TWENTY_FOUR_FIRST_BY, direct: true });
  yield* feedNear(h, SIX, foodsOwed(h, SIX, SIX_FOODS), { deadline: SIX_LAST_BY, reach: CATCH_UP_REACH, direct: true });
  yield* feedUpTo(h, TWELVE, foodsOwed(h, TWELVE, TWELVE_FOODS), { deadline: FIRST_CALL_ENDS - TICK });
  yield* bringOutReserves(h, SIX_BY_FIFTY_FOUR, FIRST_CALL_ENDS - TICK, tracker);
  yield* h.send(h.clicks.walk(SOUTH));
}

// The second runner's free movements south mustn't be blocked: held up, it crashes on the loop's (40,45) food and
// breaks the loop for the wave. A bump on its way to the food is fine (user).
const SECOND_RUNNER: RunnerGuard = { ignore: (runner) => runner.id !== 2 || runner.target !== null, timed: true };

// waits for the healer to spawn, then feeds it, keeping off the second runner's way throughout
function* feedSparingRunnerTwo(h: HealerApi, id: number, foods: number, deadline: number): ScriptSteps {
  while (h.game.healer(id) === undefined && h.time < deadline - TICK / 2) {
    const aside = stepAsideFromRunners(h, [], SECOND_RUNNER);
    yield* aside === null ? h.wait() : h.send(aside);
  }
  yield* feedAroundRunners(h, id, foods, { ...SECOND_RUNNER, deadline });
}

// Feeds the second call: the 24s's rp, 2 after a 1 food first call, else 1, then whatever brings the reserves out on time
function* feedSecondCall(h: HealerApi, firstCall: PoisonFood, tracker: PoisonTracker): ScriptSteps {
  yield* waitForNewCall(h, firstCall);
  const near = { deadline: LEAVE_FOR_RESTOCK, reach: SECOND_CALL_REACH, direct: true } as const;
  yield* feedNear(h, TWENTY_FOUR, foodsOwed(h, TWENTY_FOUR, TWENTY_FOUR_FOODS), near);
  yield* bringOutReserves(h, SECOND_CALL_RESERVES, LATEST_RESTOCK, tracker);
}

// destroys the vial and other food on the way to the dispenser, then fills the inventory with the call
function* restock(h: HealerApi): ScriptSteps {
  yield* h.send(h.clicks.walk(HEALER_DISPENSER));
  yield* destroyVial(h);
  yield* destroyOtherFood(h);
  yield* h.walkTo(HEALER_DISPENSER);
  yield* restockCalledFood(h, FULL_INVENTORY);
  // a later restock rarely makes 69.0 but mostly 72.0, so the main takes a longer cape (300 seeds)
  if (h.time >= LATE_RESTOCK - TICK / 2) {
    h.chat(LATE_RESTOCK_CALL);
  }
}
