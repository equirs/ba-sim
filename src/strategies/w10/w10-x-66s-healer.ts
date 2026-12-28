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
import { deathTick, luredOntoRole, outlivesPoison, poisonEstimate, expectFood } from "ba-sim/utils/penance";
import { SIXTY_NINE_SPAM, spamTenReserves, type TenSpam, W10_X_66S_FOODS } from "ba-sim/presets";
import { HEALER_DISPENSER } from "ba-sim/tiles";
import { BESIDE_HEALER_SPAWN, BETWEEN_SPAWNS } from "ba-sim/tiles/w10";
import { FIRST_CALL_CHANGE } from "ba-sim/mechanics";
const FIRST_TAKES = 3;

/**
 * 1 5(27) 9 4(27) // 5x restock // 3 0 0 0 9 10 6.
 * Alch the horn, take 3 times and stock. Feed the 6s once on its way to coll, block the 18s at the cave, rp the 6s in
 * coll's pocket. Restock, then spam the 36s, 42s and 48s by the cannon during main's cape.
 */
export default healerScript({
  id: "w10-x-66s-healer",
  name: "X 66s healer",
  role: "healer",
  waves: [10],
  formats: ["DuoAtt"],
  codes: [{ text: "W10 alch 3x (36 42 48)\n1 5(27) 9 4(27)\n5x restock\n3 0 0 0 9 10 6", end: 66.0 }],
  *run(h) {
    expectFood(h, W10_X_66S_FOODS);
    h.keepCalling();
    const firstCall = yield* stockFirstCall(h, FIRST_TAKES, { alch: true });
    yield* feedFirstCall(h);
    yield* rpSix(h, firstCall);
    yield* restock(h);
    yield* spamTenReserves(h, spamPlan(h));
    yield* killLateHealers(h);
  },
});

const [SIX, TWELVE, EIGHTEEN, TWENTY_FOUR, THIRTY_SIX, FORTY_TWO, FORTY_EIGHT] = [1, 2, 3, 4, 5, 6, 7];
// far click the poison vent, path goes up x=39 to meet the 6s
const POISON_VENT = tile(45, 38);
const TO_THE_SIX = 9.0;
const SIX_FIRST_BY = 12.0;
// 4 if the 12s stands still after spraying, otherwise 3 to make it to the cave for the 18s
const TWELVE_EARLY_FOODS = 4;
const TWELVE_WALKING_FOODS = 3;
const LEAVE_FOR_EIGHTEEN = 16.2;
const EIGHTEEN_FOODS = 9;
const BEFORE_TWENTY_FOUR = 23.4;
const TWENTY_FOUR_FOODS = 4;
const TWELVE_FOODS = 5;
const FIRST_CALL_FOODS_BY = 27.0;

// first call, 1 5(27) 9 4(27)
function* feedFirstCall(h: HealerApi): ScriptSteps {
  yield* h.send(h.clicks.scenery(POISON_VENT, "Dunk"));
  yield* h.waitUntilTime(TO_THE_SIX);
  yield* feedUpTo(h, SIX, 1, { deadline: SIX_FIRST_BY });
  yield* h.startWalking(BETWEEN_SPAWNS);
  const walkingOff = () => twelveWalksOff(h) && (h.game.healer(TWELVE)?.foodsEaten ?? 0) >= TWELVE_WALKING_FOODS;
  yield* feedUpTo(h, TWELVE, TWELVE_EARLY_FOODS, { deadline: () => (walkingOff() ? 0 : LEAVE_FOR_EIGHTEEN) });
  yield* headForSpawn(h, EIGHTEEN, BESIDE_HEALER_SPAWN);
  yield* feedUpTo(h, EIGHTEEN, EIGHTEEN_FOODS, { deadline: BEFORE_TWENTY_FOUR });
  // 24s's last food lands on 27.0, then the 12s's
  yield* feedUpTo(h, TWENTY_FOUR, TWENTY_FOUR_FOODS - 1, { deadline: FIRST_CALL_FOODS_BY - TICK });
  // if the 18s is still short when the 24s spawns and neither is on you, finish the 18s now
  if (!onThePlayer(h, EIGHTEEN) && !onThePlayer(h, TWENTY_FOUR)) {
    const deadline = FIRST_CALL_FOODS_BY - TICK;
    yield* feedUpTo(h, EIGHTEEN, foodsOwed(h, EIGHTEEN, EIGHTEEN_FOODS), { deadline });
  }
  yield* landAtOrAfter(h, FIRST_CALL_FOODS_BY);
  yield* feedUpTo(h, TWENTY_FOUR, foodsOwed(h, TWENTY_FOUR, TWENTY_FOUR_FOODS), {
    deadline: FIRST_CALL_FOODS_BY + TICK,
  });
  yield* feedUpTo(h, TWELVE, foodsOwed(h, TWELVE, TWELVE_FOODS), { deadline: FIRST_CALL_CHANGE - TICK });
}

// whether the 12s walks off after spraying you
function twelveWalksOff(h: HealerApi): boolean {
  const twelve = h.game.healer(TWELVE);
  return twelve !== undefined && twelve.sprayed !== null && !sameTile(twelve.nextPosition, twelve.position);
}

function onThePlayer(h: HealerApi, id: number): boolean {
  const healer = h.game.healer(id);
  return healer !== undefined && luredOntoRole(h, healer, "healer");
}

// toward the 6s, coll pockets it nw of the poison pool
const TO_THE_POCKET = tile(42, 23);
const SIX_FOODS = 4;
const LATEST_RESTOCK = 37.2;

// go to the pocketed 6s, destroy the vial on the way, feed it the second call
function* rpSix(h: HealerApi, firstCall: PoisonFood): ScriptSteps {
  yield* h.startWalking(TO_THE_POCKET);
  yield* destroyVial(h);
  yield* waitForNewCall(h, firstCall);
  yield* feedUpTo(h, SIX, foodsOwed(h, SIX, SIX_FOODS), { deadline: LATEST_RESTOCK });
  // if you're late, still feed it as long as that kills it by 48.0 for the 48s
  const lastFood = latestSixFood(h);
  if (lastFood > h.time) {
    yield* feedUpTo(h, SIX, foodsOwed(h, SIX, SIX_FOODS), { deadline: lastFood - TICK });
  }
}

const SIX_DIES_BY = 48.0;

// latest its last food can land and still kill it by 48.0, assuming one a tick. 0 if it dies by then anyway or can't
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

const LATE_RESTOCK_END = 45.0;
const LATE_END_CALL = "66.6";
const FULL_INVENTORY = 27;
// a 6th take rarely gets used if reserves are on time, better to start spamming a tick sooner
const RESTOCK_TAKES = 5;

// destroy other food on the way to the dispenser, fill up on the call
function* restock(h: HealerApi): ScriptSteps {
  yield* h.startWalking(HEALER_DISPENSER);
  yield* destroyOtherFood(h);
  // click the dispenser from here, first take lands as you arrive
  yield* restockCalledFood(h, FULL_INVENTORY, RESTOCK_TAKES);
  // late reserve means a longer spam, so use the full inventory
  if (reserveLate(h)) {
    yield* restockCalledFood(h, FULL_INVENTORY);
  }
  // if the restock is later than this, main needs the guaranteed interface with the cape
  if (h.time >= LATE_RESTOCK_END - TICK / 2) {
    h.chat(LATE_END_CALL);
  }
}

const FORTY_TWO_OUT = 42.6;
const TWELVE_DIES_BY = 42.0;

// Whether the 36s or 42s didn't spawn on time. Before the 42s is due, go by the 12s's poison when you last saw it.
function reserveLate(h: HealerApi): boolean {
  const out = h.game.healersOut;
  if (out < THIRTY_SIX || h.time >= FORTY_TWO_OUT - TICK / 2) {
    return out < FORTY_TWO;
  }
  const seen = h.game.lastSeenHealer(TWELVE);
  const twelveDiesBy = h.game.tick + Math.round((TWELVE_DIES_BY - h.time) / TICK);
  return seen !== undefined && outlivesPoison(seen.healer, seen.seenOn, twelveDiesBy);
}

const FORTY_TWO_SPAWN = 42.0;
const SPAM: TenSpam = {
  first: THIRTY_SIX,
  last: FORTY_EIGHT,
  spared: 0,
  codeFoods: { [THIRTY_SIX]: 9, [FORTY_TWO]: 10, [FORTY_EIGHT]: 6 },
  // 48s picks a target a tick after spawning, a missing reserve comes at 54.0
  lastPicked: 48.6,
  lateCall: "54sp",
  finishFirst: true,
  stepOntoFirst: false,
  // don't feed the 42s before 50.4, stay on (24,31) to finish the 36s
  tagFrom: 50.4,
  // beside the 48s and 42s
  meetLastOn: tile(24, 33),
};
// no 42s: still 9 on the 36s, use X 69s's foods for the 48s and 54s
const NO_FORTY_TWO_SPAM: TenSpam = {
  ...SIXTY_NINE_SPAM,
  codeFoods: { [THIRTY_SIX]: 9, [FORTY_TWO]: 8, [FORTY_EIGHT]: 10 },
  finishFirst: true,
  stepOntoFirst: false,
  spareForLater: true,
};

// Which spam to use for the reserves that came out, you know this from your own foods. No 36s: play X 69s. No 42s: only
// the last two are like X 69s.
function spamPlan(h: HealerApi): TenSpam {
  const first = h.game.healer(THIRTY_SIX) ?? h.game.lastSeenHealer(THIRTY_SIX)?.healer;
  const noThirtySix = h.game.healersOut < THIRTY_SIX || (first?.spawnedOn ?? 0) >= waveTick(FORTY_TWO_SPAWN);
  if (noThirtySix) {
    return SIXTY_NINE_SPAM;
  }
  return h.game.healersOut < FORTY_TWO ? NO_FORTY_TWO_SPAM : SPAM;
}
