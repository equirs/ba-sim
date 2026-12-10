import { healerScript, sameTile, TICK, tile, type HealerApi, type ScriptSteps } from "ba-sim";
import {
  destroyOtherFood,
  destroyVial,
  feedUpTo,
  foodsOwed,
  killLateHealers,
  landAtOrAfter,
  luredOntoRole,
  restockCalledFood,
  spamTenReserves,
  stockFirstCall,
  waitForNewCall,
  type TenSpam,
} from "ba-sim/strats";
import { HEALER_DISPENSER } from "ba-sim/tiles";

const SIX = 1;
const TWELVE = 2;
const EIGHTEEN = 3;
const TWENTY_FOUR = 4;
const THIRTY_SIX = 5;
const FORTY_TWO = 6;
const FORTY_EIGHT = 7;
const FIRST_TAKES = 3;
// a far click on the poison vent, whose path goes up x=39 to meet the 6s (recording)
const POISON_VENT = tile(45, 38);
const TO_THE_SIX = 9.0;
const SIX_FIRST_BY = 12.0;
const NEAR_SPAWN = tile(39, 45);
// 4 on a 12s standing still after its spray, else 3, so the player reaches the cave for the 18s (user)
const TWELVE_EARLY_FOODS = 4;
const TWELVE_WALKING_FOODS = 3;
const LEAVE_FOR_EIGHTEEN = 16.2;
// beside the cave, where the player blocks the 18s (recording)
const AT_THE_CAVE = tile(37, 46);
const EIGHTEEN_FOODS = 9;
const BEFORE_TWENTY_FOUR = 23.4;
const TWENTY_FOUR_FOODS = 4;
const TWELVE_FOODS = 5;
const FIRST_CALL_FOODS_BY = 27.0;
const FIRST_CALL_ENDS = 30.6;
// toward the 6s, pocketed north-west of the poison pool by the collector (recording)
const TO_THE_POCKET = tile(42, 23);
const SIX_FOODS = 4;
const LATEST_RESTOCK = 37.2;
const FULL_INVENTORY = 27;
const SPAM: TenSpam = {
  first: THIRTY_SIX,
  last: FORTY_EIGHT,
  spared: 0,
  codeFoods: { [THIRTY_SIX]: 9, [FORTY_TWO]: 10, [FORTY_EIGHT]: 6 },
  // the 48s picks a target a tick after it spawns, and a missing reserve comes at 54.0
  lastPicked: 48.6,
  lateCall: "54sp",
  finishFirst: true,
  stepOntoFirst: false,
  // the 42s's first food waits for 50.4, so the player stays on (24,31) to finish the 36s (user)
  tagFrom: 50.4,
  // beside the 48s and the 42s (user)
  meetLastOn: tile(24, 33),
};

/**
 * The healer's half of W10 X 66s, with the code 1 5(27) 9 4(27) // 5x restock // 3 0 0 0 9 10 6. Alchs the horn before
 * taking the first call 3 times and stocking up. Feeds the 6s once on
 * its way to the collector, blocks the 18s at the cave, then rps the 6s in the collector's pocket. Restocks, then spams
 * the 36s, 42s and 48s by the cannon during the main's cape stall (user).
 */
export default healerScript({
  id: "w10-x-66s-healer",
  name: "W10 X 66s healer",
  role: "healer",
  waves: [10],
  codes: [{ text: "W10 alch 3x (36 42 48)\n1 5(27) 9 4(27)\n5x restock\n3 0 0 0 9 10 6", end: 66.0 }],
  *run(h) {
    h.keepCalling();
    yield* h.send(h.clicks.walk(HEALER_DISPENSER));
    yield* h.alchHorn();
    yield* stockFirstCall(h, FIRST_TAKES);
    yield* feedFirstCall(h);
    yield* rpSix(h);
    yield* restock(h);
    yield* spamTenReserves(h, SPAM);
    yield* killLateHealers(h);
  },
});

// Feeds the first call, 1 5(27) 9 4(27)
function* feedFirstCall(h: HealerApi): ScriptSteps {
  yield* h.send(h.clicks.scenery(POISON_VENT, "Dunk"));
  yield* h.waitUntilTime(TO_THE_SIX);
  yield* feedUpTo(h, SIX, 1, { deadline: SIX_FIRST_BY });
  yield* h.send(h.clicks.walk(NEAR_SPAWN));
  const walkingOff = () => twelveWalksOff(h) && (h.game.healer(TWELVE)?.foodsEaten ?? 0) >= TWELVE_WALKING_FOODS;
  yield* feedUpTo(h, TWELVE, TWELVE_EARLY_FOODS, { deadline: () => (walkingOff() ? 0 : LEAVE_FOR_EIGHTEEN) });
  yield* h.send(h.clicks.walk(AT_THE_CAVE));
  yield* feedUpTo(h, EIGHTEEN, EIGHTEEN_FOODS, { deadline: BEFORE_TWENTY_FOUR });
  // the (27)s: the 24s's last food lands on 27.0, then the 12s's
  yield* feedUpTo(h, TWENTY_FOUR, TWENTY_FOUR_FOODS - 1, { deadline: FIRST_CALL_FOODS_BY - TICK });
  // an arrive delay can leave the 18s short by the 24s's spawn, and with neither on the player it gets the rest now (user)
  if (!onThePlayer(h, EIGHTEEN) && !onThePlayer(h, TWENTY_FOUR)) {
    const deadline = FIRST_CALL_FOODS_BY - TICK;
    yield* feedUpTo(h, EIGHTEEN, foodsOwed(h, EIGHTEEN, EIGHTEEN_FOODS), { deadline });
  }
  yield* landAtOrAfter(h, FIRST_CALL_FOODS_BY);
  yield* feedUpTo(h, TWENTY_FOUR, foodsOwed(h, TWENTY_FOUR, TWENTY_FOUR_FOODS), {
    deadline: FIRST_CALL_FOODS_BY + TICK,
  });
  yield* feedUpTo(h, TWELVE, foodsOwed(h, TWELVE, TWELVE_FOODS), { deadline: FIRST_CALL_ENDS - TICK });
}

function onThePlayer(h: HealerApi, id: number): boolean {
  const healer = h.game.healer(id);
  return healer !== undefined && luredOntoRole(h, healer, "healer");
}

// whether the 12s walks off after spraying the player
function twelveWalksOff(h: HealerApi): boolean {
  const twelve = h.game.healer(TWELVE);
  return twelve !== undefined && twelve.sprayed !== null && !sameTile(twelve.nextPosition, twelve.position);
}

// heads for the pocketed 6s, destroying the vial on the way, and feeds it the second call
function* rpSix(h: HealerApi): ScriptSteps {
  const firstCall = yield* h.hearCall();
  yield* h.send(h.clicks.walk(TO_THE_POCKET));
  yield* destroyVial(h);
  yield* waitForNewCall(h, firstCall);
  yield* feedUpTo(h, SIX, foodsOwed(h, SIX, SIX_FOODS), { deadline: LATEST_RESTOCK });
}

// destroys the other food on the way to the dispenser, then fills the inventory with the call
function* restock(h: HealerApi): ScriptSteps {
  yield* h.send(h.clicks.walk(HEALER_DISPENSER));
  yield* destroyOtherFood(h);
  // the first take's click walks the rest of the way, landing on arrival (recording)
  yield* restockCalledFood(h, FULL_INVENTORY);
}
