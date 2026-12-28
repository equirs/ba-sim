import { healerScript, tile, type HealerApi, type PoisonFood, type ScriptSteps } from "ba-sim";
import { TICK, waveTick, eachTick } from "ba-sim/utils/basics";
import { waitForNewCall } from "ba-sim/utils/calls";
import {
  bringOutReserves,
  destroyOtherFood,
  destroyVial,
  feedAroundRunners,
  feedNear,
  feedOnceOut,
  feedUpTo,
  foodsOwed,
  headForSpawn,
  killLateHealers,
  restockCalledFood,
  stockFirstCall,
  type ReserveGoal,
} from "ba-sim/utils/healer";
import { stepAsideFromRunners, type RunnerGuard } from "ba-sim/utils/movement";
import { poisonTracker, type PoisonTracker, expectFood, goesForFood } from "ba-sim/utils/penance";
import { SIXTY_NINE_SPAM, spamTenReserves, W10_X_69S_FOODS } from "ba-sim/presets";
import { HEALER_DISPENSER } from "ba-sim/tiles";
import { BESIDE_HEALER_SPAWN } from "ba-sim/tiles/w10";
import { FIRST_CALL_CHANGE } from "ba-sim/mechanics";

/**
 * 3(24.6) 5(27) 6 1/2 // 0 0 0 2/1 // full restock // 0 0 0 0 8 8 10.
 * Take twice and stock, block the 18s at the cave. Restock 27 of the second call, spam the 42s, 48s and 54s by the
 * cannon during main's cape.
 */
export default healerScript({
  id: "w10-x-69s-healer",
  name: "X 69s healer",
  role: "healer",
  waves: [10],
  formats: ["DuoAtt"],
  codes: [{ text: "W10 2x (42 48 54)\n3(24.6) 5(27) 6 1/2\n0 0 0 2/1\nfull restock (27)\n0 0 0 0 8 8 10", end: 69.0 }],
  *run(h) {
    expectFood(h, W10_X_69S_FOODS);
    h.keepCalling();
    const tracker = poisonTracker();
    yield* eachTick(() => tracker.update(h.game.tick, h.game.healers), play(h, tracker));
  },
});

function* play(h: HealerApi, tracker: PoisonTracker): ScriptSteps {
  const firstCall = yield* stockFirstCall(h, 2);
  yield* feedFirstCall(h, tracker);
  yield* feedSecondCall(h, firstCall, tracker);
  yield* restock(h);
  yield* spamTenReserves(h, SIXTY_NINE_SPAM);
  yield* killLateHealers(h);
}

const [SIX, TWELVE, EIGHTEEN, TWENTY_FOUR, FORTY_TWO, FORTY_EIGHT, FIFTY_FOUR] = [1, 2, 3, 4, 5, 6, 7];
// on the way from the dispenser to the spawn, then beside it so the 6s lures on you
const ON_THE_WAY = tile(44, 38);
const TO_THE_SIX = 9.0;
const NEAR_SPAWN = tile(39, 46);
// 6s's first food lands at 12.6 in this code
const SIX_FIRST_BY = 12.0;
const TWELVE_EARLY_FOODS = 3;
// always block the 18s at the cave, even if the 12s only has 2 or 3 foods
const LEAVE_FOR_EIGHTEEN = 16.2;
const EIGHTEEN_FOODS = 6;
// before the 24s spawns
const BEFORE_TWENTY_FOUR = 23.4;
// rp the 6s if it's close, once the 18s is done and before the 24s spawns
const SIX_RP_REACH = 4;
const SIX_FOODS = 3;
const TWENTY_FOUR_FIRST_BY = 25.8;
const SIX_LAST_BY = 28.2;
const TWELVE_FOODS = 5;
// go south after first call, so the 24s runs south as the call changes
const SOUTH = tile(39, 38);
const CATCH_UP_REACH = 8;
// 12s, 18s and 6s have to die on time to bring out the 42s, 48s and 54s
const RESERVES: ReserveGoal = {
  spawnOn: { [FORTY_TWO]: waveTick(42.0), [FORTY_EIGHT]: waveTick(48.0), [FIFTY_FOUR]: waveTick(54.0) },
  code: { [SIX]: 0, [TWELVE]: 0, [EIGHTEEN]: 0 },
};
// if the 6s is short, feed it more so it dies by 54.0 for the 54s
const SIX_BY_FIFTY_FOUR: ReserveGoal = { ...RESERVES, code: { [SIX]: 0 } };

// first call, 3(24.6) 5(27) 6 1/2
function* feedFirstCall(h: HealerApi, tracker: PoisonTracker): ScriptSteps {
  yield* h.startWalking(ON_THE_WAY);
  yield* h.waitUntilTime(TO_THE_SIX);
  yield* h.startWalking(NEAR_SPAWN);
  yield* feedUpTo(h, SIX, 1, { deadline: SIX_FIRST_BY });
  yield* feedSparingRunnerTwo(h, TWELVE, TWELVE_EARLY_FOODS, LEAVE_FOR_EIGHTEEN);
  yield* headForSpawn(h, EIGHTEEN, BESIDE_HEALER_SPAWN);
  yield* feedSparingRunnerTwo(h, EIGHTEEN, EIGHTEEN_FOODS, BEFORE_TWENTY_FOUR);
  yield* feedNear(h, SIX, foodsOwed(h, SIX, 2), { deadline: BEFORE_TWENTY_FOUR, reach: SIX_RP_REACH, direct: true });
  yield* headForSpawn(h, TWENTY_FOUR, BESIDE_HEALER_SPAWN);
  yield* feedOnceOut(h, TWENTY_FOUR, 1, { deadline: TWENTY_FOUR_FIRST_BY, direct: true });
  yield* feedNear(h, SIX, foodsOwed(h, SIX, SIX_FOODS), { deadline: SIX_LAST_BY, reach: CATCH_UP_REACH, direct: true });
  yield* feedUpTo(h, TWELVE, foodsOwed(h, TWELVE, TWELVE_FOODS), { deadline: FIRST_CALL_CHANGE - TICK });
  yield* bringOutReserves(h, SIX_BY_FIFTY_FOUR, FIRST_CALL_CHANGE - TICK, tracker);
  yield* h.startWalking(SOUTH);
}

// Don't block the second runner's free movements south, otherwise it crashes on (40,45) and breaks the auto multi for
// the rest of the wave. Bumping it on its way to the food is fine.
const SECOND_RUNNER: RunnerGuard = { ignore: (runner) => runner.id !== 2 || goesForFood(runner), timed: true };

// wait for the healer to spawn, then feed it, staying out of the second runner's way
function* feedSparingRunnerTwo(h: HealerApi, id: number, foods: number, deadline: number): ScriptSteps {
  while (h.game.healer(id) === undefined && h.time < deadline - TICK / 2) {
    const aside = stepAsideFromRunners(h, [], SECOND_RUNNER);
    yield* aside === null ? h.wait() : h.send(aside);
  }
  yield* feedAroundRunners(h, id, foods, { ...SECOND_RUNNER, deadline });
}

const TWENTY_FOUR_FOODS = 3;
const SECOND_CALL_REACH = 8;
const LEAVE_FOR_RESTOCK = 33.6;
// can delay the restock until now to save a reserve's spawn
const LATEST_RESTOCK = 37.2;
// use the 24s in second call if another healer wanders off, e.g. a 6s that left after its first food
const SECOND_CALL_RESERVES: ReserveGoal = {
  ...RESERVES,
  code: { ...RESERVES.code, [TWENTY_FOUR]: 0 },
  standIn: TWENTY_FOUR,
};

// Second call: rp the 24s (2 if it had 1 in first call, otherwise 1), then whatever it takes to bring reserves out on
// time.
function* feedSecondCall(h: HealerApi, firstCall: PoisonFood, tracker: PoisonTracker): ScriptSteps {
  yield* waitForNewCall(h, firstCall);
  const near = { deadline: LEAVE_FOR_RESTOCK, reach: SECOND_CALL_REACH, direct: true } as const;
  yield* feedNear(h, TWENTY_FOUR, foodsOwed(h, TWENTY_FOUR, TWENTY_FOUR_FOODS), near);
  yield* bringOutReserves(h, SECOND_CALL_RESERVES, LATEST_RESTOCK, tracker);
}

const FULL_INVENTORY = 27;
// call the later end if your last take lands this late
const LATE_RESTOCK = 46.8;
const LATE_RESTOCK_CALL = "72+";

// destroy the vial and other food on the way to the dispenser, fill up on the call
function* restock(h: HealerApi): ScriptSteps {
  yield* h.startWalking(HEALER_DISPENSER);
  yield* destroyVial(h);
  yield* destroyOtherFood(h);
  yield* h.walkTo(HEALER_DISPENSER);
  yield* restockCalledFood(h, FULL_INVENTORY);
  // a later restock rarely makes 69.0 but usually makes 72.0, so main uses a longer cape
  if (h.time >= LATE_RESTOCK - TICK / 2) {
    h.chat(LATE_RESTOCK_CALL);
  }
}
