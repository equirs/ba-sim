import { healerScript, tile, type HealerApi, type PoisonFood, type ScriptSteps } from "ba-sim";
import { sameTile, TICK, waveTick } from "ba-sim/utils/basics";
import { waitForNewCall } from "ba-sim/utils/calls";
import {
  destroyOtherFood,
  destroyVial,
  feedUpTo,
  foodsOwed,
  headForSpawn,
  killLateHealers,
  landAtOrAfter,
  restockCalledFood,
  stockFirstCall,
} from "ba-sim/utils/healer";
import { deathTick, luredOntoRole, outlivesPoison, poisonEstimate } from "ba-sim/utils/penance";
import { SIXTY_NINE_SPAM, spamTenReserves, type TenSpam } from "ba-sim/presets";
import { HEALER_DISPENSER } from "ba-sim/tiles";

const SIX = 1;
const TWELVE = 2;
const EIGHTEEN = 3;
const TWENTY_FOUR = 4;
const THIRTY_SIX = 5;
const FORTY_TWO = 6;
const FORTY_EIGHT = 7;
const FIRST_TAKES = 3;
// a far click on the poison vent, whose path goes up x=39 to meet the 6s
const POISON_VENT = tile(45, 38);
const TO_THE_SIX = 9.0;
const SIX_FIRST_BY = 12.0;
const NEAR_SPAWN = tile(39, 45);
// 4 on a 12s standing still after its spray, else 3, so the player reaches the cave for the 18s
const TWELVE_EARLY_FOODS = 4;
const TWELVE_WALKING_FOODS = 3;
const LEAVE_FOR_EIGHTEEN = 16.2;
// beside the cave, where the player blocks the 18s
const AT_THE_CAVE = tile(37, 46);
const EIGHTEEN_FOODS = 9;
const BEFORE_TWENTY_FOUR = 23.4;
const TWENTY_FOUR_FOODS = 4;
const TWELVE_FOODS = 5;
const FIRST_CALL_FOODS_BY = 27.0;
const FIRST_CALL_ENDS = 30.6;
// toward the 6s, pocketed north-west of the poison pool by the collector
const TO_THE_POCKET = tile(42, 23);
const SIX_FOODS = 4;
const LATEST_RESTOCK = 37.2;
const SIX_DIES_BY = 48.0;
const LATE_RESTOCK_END = 45.0;
const LATE_END_CALL = "66.6";
const FULL_INVENTORY = 27;
// a 6th take's foods rarely get used with the reserves on time, so the tick goes to the spam
const RESTOCK_TAKES = 5;
const FORTY_TWO_OUT = 42.6;
const FORTY_TWO_SPAWN = 42.0;
const TWELVE_DIES_BY = 42.0;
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
  // the 42s's first food waits for 50.4, so the player stays on (24,31) to finish the 36s
  tagFrom: 50.4,
  // beside the 48s and the 42s
  meetLastOn: tile(24, 33),
};
// with no 42s, the 36s keeps its 9 and the 48s and 54s get X 69s's foods
const NO_FORTY_TWO_SPAM: TenSpam = {
  ...SIXTY_NINE_SPAM,
  codeFoods: { [THIRTY_SIX]: 9, [FORTY_TWO]: 8, [FORTY_EIGHT]: 10 },
  finishFirst: true,
  stepOntoFirst: false,
  spareForLater: true,
};

/**
 * The healer's half of W10 X 66s, with the code 1 5(27) 9 4(27) // 5x restock // 3 0 0 0 9 10 6. Alchs the horn before
 * taking the first call 3 times and stocking up. Feeds the 6s once on its way to the collector, blocks the 18s at the
 * cave, then rps the 6s in the collector's pocket. Restocks, then spams the 36s, 42s and 48s by the cannon during the
 * main's cape stall.
 */
export default healerScript({
  id: "w10-x-66s-healer",
  name: "X 66s healer",
  role: "healer",
  waves: [10],
  formats: ["DuoAtt"],
  codes: [{ text: "W10 alch 3x (36 42 48)\n1 5(27) 9 4(27)\n5x restock\n3 0 0 0 9 10 6", end: 66.0 }],
  *run(h) {
    h.keepCalling();
    yield* h.send(h.clicks.walk(HEALER_DISPENSER));
    yield* h.alchHorn();
    const firstCall = yield* stockFirstCall(h, FIRST_TAKES);
    yield* feedFirstCall(h);
    yield* rpSix(h, firstCall);
    yield* restock(h);
    yield* spamTenReserves(h, spamPlan(h));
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
  yield* headForSpawn(h, EIGHTEEN, AT_THE_CAVE);
  yield* feedUpTo(h, EIGHTEEN, EIGHTEEN_FOODS, { deadline: BEFORE_TWENTY_FOUR });
  // the (27)s: the 24s's last food lands on 27.0, then the 12s's
  yield* feedUpTo(h, TWENTY_FOUR, TWENTY_FOUR_FOODS - 1, { deadline: FIRST_CALL_FOODS_BY - TICK });
  // an arrive delay can leave the 18s short by the 24s's spawn, and with neither on the player it gets the rest now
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

// whether the 36s or 42s missed its spawn. Before the 42s is due, the 12s's poison as last seen tells
function reserveLate(h: HealerApi): boolean {
  const out = h.game.healersOut;
  if (out < THIRTY_SIX || h.time >= FORTY_TWO_OUT - TICK / 2) {
    return out < FORTY_TWO;
  }
  const seen = h.game.lastSeenHealer(TWELVE);
  const twelveDiesBy = h.game.tick + Math.round((TWELVE_DIES_BY - h.time) / TICK);
  return seen !== undefined && outlivesPoison(seen.healer, seen.seenOn, twelveDiesBy);
}

// the spam for the reserves out, which the player knows from their own foods: with no 36s the team plays X 69s, with no
// 42s only the last two go like it
function spamPlan(h: HealerApi): TenSpam {
  const first = h.game.healer(THIRTY_SIX) ?? h.game.lastSeenHealer(THIRTY_SIX)?.healer;
  const noThirtySix = h.game.healersOut < THIRTY_SIX || (first?.spawnedOn ?? 0) >= waveTick(FORTY_TWO_SPAWN);
  if (noThirtySix) {
    return SIXTY_NINE_SPAM;
  }
  return h.game.healersOut < FORTY_TWO ? NO_FORTY_TWO_SPAM : SPAM;
}

// whether the 12s walks off after spraying the player
function twelveWalksOff(h: HealerApi): boolean {
  const twelve = h.game.healer(TWELVE);
  return twelve !== undefined && twelve.sprayed !== null && !sameTile(twelve.nextPosition, twelve.position);
}

// heads for the pocketed 6s, destroying the vial on the way, and feeds it the second call
function* rpSix(h: HealerApi, firstCall: PoisonFood): ScriptSteps {
  yield* h.send(h.clicks.walk(TO_THE_POCKET));
  yield* destroyVial(h);
  yield* waitForNewCall(h, firstCall);
  yield* feedUpTo(h, SIX, foodsOwed(h, SIX, SIX_FOODS), { deadline: LATEST_RESTOCK });
  // a late rp still puts the owed foods on while they kill the 6s by 48.0, for the 48s
  const lastFood = latestSixFood(h);
  if (lastFood > h.time) {
    yield* feedUpTo(h, SIX, foodsOwed(h, SIX, SIX_FOODS), { deadline: lastFood - TICK });
  }
}

// the latest time the 6s's last owed food can land, a tick after the one before, and still kill it by 48.0, or 0 when it
// dies by then anyway or can't
function latestSixFood(h: HealerApi): number {
  const six = h.game.healer(SIX);
  const owed = SIX_FOODS - (six?.foodsEaten ?? SIX_FOODS);
  if (six === undefined || six.dying || owed <= 0) {
    return 0;
  }
  const estimate = poisonEstimate(six);
  const now = h.game.tick;
  const by = now + Math.round((SIX_DIES_BY - h.time) / TICK);
  if (deathTick(estimate, now) <= by) {
    return 0;
  }
  let latest = 0;
  for (let last = now + owed; last <= by; last++) {
    const fedOn = Array.from({ length: owed }, (_, i) => last - i);
    latest = deathTick(estimate, now, undefined, fedOn) <= by ? last : latest;
  }
  return latest === 0 ? 0 : h.time + (latest - now) * TICK;
}

// destroys the other food on the way to the dispenser, then fills the inventory with the call
function* restock(h: HealerApi): ScriptSteps {
  yield* h.send(h.clicks.walk(HEALER_DISPENSER));
  yield* destroyOtherFood(h);
  // the first take's click walks the rest of the way, landing on arrival
  yield* restockCalledFood(h, FULL_INVENTORY, RESTOCK_TAKES);
  // a late reserve makes a longer spam, which uses the full inventory
  if (reserveLate(h)) {
    yield* restockCalledFood(h, FULL_INVENTORY);
  }
  // a later restock needs the main's guaranteed interface on the cape
  if (h.time >= LATE_RESTOCK_END - TICK / 2) {
    h.chat(LATE_END_CALL);
  }
}
