import {
  chebyshev,
  healerScript,
  sameTile,
  TICK,
  tile,
  waveTick,
  type HealerApi,
  type HealerView,
  type PoisonFood,
  type ScriptSteps,
} from "ba-sim";
import {
  bringOutReserves,
  destroyOtherFood,
  eachTick,
  feedFromTile,
  feedGuessingCall,
  feedNear,
  feedOnceOut,
  guessPoison,
  feedUpTo,
  follows,
  foodsEaten,
  foodsToDieBy,
  foodsOwed,
  healerNear,
  killLateHealers,
  landAtOrAfter,
  lastFreshSpawnClick,
  leaveForFreshSpawn,
  livingHealer,
  luredOntoRole,
  poisonTracker,
  rpCalledBy,
  stockFirstCall,
  stopWhen,
  toTheDispenserAround,
  type PoisonTracker,
  type ReserveGoal,
  deathAfter,
} from "ba-sim/strats";
import { EAST_LAUNCHER, HEALER_DISPENSER, SPAWN_MEET } from "ba-sim/tiles";

const SIX = 1;
const TWELVE = 2;
const EIGHTEEN = 3;
const TWENTY_FOUR = 4;
const THIRTY = 5;
const THIRTY_SIX = 6;
const FIFTY_FOUR = 7;
// where the player waits while the defender lures the 6s around the trap to the east wall
const SIX_WAIT = tile(46, 37);
// the 6s comes this close on its way to the defender before its first click
const SIX_CLOSE = 4;
const SIX_FIRST_FOODS = 3;
const SIX_FOODS = 4;
const SIX_RP = 24.0;
const TO_TWELVE = 12.6;
// the 12s's foods before the 18s's first, then the rest, which kill it by 36.0 for the 36s
const TWELVE_EARLY_FOODS = 6;
const TWELVE_FOODS = 9;
const SPAWN_SIDE = tile(43, 43);
// beside the 18s's spawn, as it chases the defender west (recording)
const BY_EIGHTEEN_SPAWN = tile(42, 44);
const TO_EIGHTEEN = 17.4;
const THIRTY_WAIT = tile(43, 44);
const FIRST_CALL_ENDS = 29.4;
// how far the player goes for a first call healer's last foods
const CATCH_UP_REACH = 8;
// The 18s's rp and the 24s's second call foods: 2 after a 1 food first call, else 1 at 39, or 2 at 33 with the 24s
// beside the player (user)
const EIGHTEEN_RP = 33.0;
const EIGHTEEN_FOODS = 2;
const TWENTY_FOUR_RP = 39.0;
const NEXT_TO = 1;
const SECOND_CALL_REACH = 8;
// the restock's takes of the call, then a Stock-Up for a mix in case the call changes (user's "3x left click")
const RESTOCK_TAKES = 3;
const LEAVE_FOR_RESTOCK = 39.0;
const RP_ON_THE_WAY_BY = 41.4;
// south-east of the cannon, out of the 54s spawn's sight, where the player comes back to after the restock (recordings)
const OUT_OF_SPAWN_SIGHT = tile(42, 29);
const BACK_BY = 55.8;
const FIFTY_FOUR_TARGETS = 54.6;
// The last foods after the restock, in the stalled second call. The one north of the cannon in the reds gets a tag,
// the other the code's foods (user).
const THIRTY_SIX_FOODS = 5;
const THIRTY_FOODS = 4;
const GOAL_END = waveTick(69.0);
// A 30s or 36s this far off the launcher, as one that follows the player to the dispenser is, rules out 69.0. The player
// calls 72 for the main's cape, feeds a follower there, and finishes it after the 54s's spam (user's recording).
const FAR_OFF = 7;
const LATE_END = waveTick(72.0);
const LATE_CALL = "72+";
const WANDERER_FOODS_NOW = 3;
const LEAVE_WANDERER = 53.4;
const MOST_LATE_FOODS = 5;
const RP_REACH = 5;
const TAG = 1;
// a tag left until the 54s comes in would cost its spam
const TAG_BY = 59.4;

/**
 * The healer's half of W8 X, with the 2x code 4(24) 9 1 1/2 // 0 0 1(33) 2/1(39) 1 1 // 3x restock // 0 0 0 0 4(57)[63]
 * 5(51)[57] spam. The 12s's 9 foods bring out the 36s on 36.0 and the 6s's 4 the 54s on 54.0. It alchs the horn, takes
 * the first call twice and stocks up, and feeds the 6s as the defender loops it around to the east wall.
 */
export default healerScript({
  id: "w8-x-healer",
  name: "W8 X healer",
  role: "healer",
  waves: [8],
  codes: [
    {
      text: "W8 alch 2x (36 54)\n4(24) 9 1 1/2\n0 0 1(33) 2/1(39) 1 1\n3x left click restock\n+0 0 0 0 4(57)[63] 5(51)[57] spam",
      end: 69.0,
    },
  ],
  *run(h) {
    h.keepCalling();
    // counts the healers' hitsplats from the start, as a healer player does
    const tracker = poisonTracker();
    yield* eachTick(() => tracker.update(h.game.tick, h.game.healers), play(h, tracker));
  },
});

function* play(h: HealerApi, tracker: PoisonTracker): ScriptSteps {
  yield* h.send(h.clicks.walk(HEALER_DISPENSER));
  yield* h.waitUntilTime(0.6);
  yield* h.alchHorn();
  const firstCall = yield* stockFirstCall(h, 2);
  const twentyFourFoods = yield* feedFirstCall(h, firstCall);
  const call = yield* feedSecondCall(h, firstCall, twentyFourFoods, tracker);
  yield* restock(h, call);
  const wandering = yield* backFromRestock(h);
  yield* feedLastFoods(h, wandering, call);
  yield* killLateHealers(h, { food: guessPoison(h, call) });
}

// A 6s that missed its 4(24) gets extra second call food, so it dies by 54.0 for the 54s (user)
const SIX_BY_FIFTY_FOUR: ReserveGoal = { cap: 5, spawnOn: { [FIFTY_FOUR]: waveTick(54.0) }, code: { [SIX]: 0 } };

// the 24s's first call foods: 2 on tofu, or on worms with the horn alched, else 1 (user)
function twentyFourFirstFoods(firstCall: PoisonFood): number {
  return firstCall === "poisoned-meat" ? 1 : 2;
}

/** Feeds the first call, 4(24) 9 1 1/2, and returns the 24s's foods. */
function* feedFirstCall(h: HealerApi, firstCall: PoisonFood): ScriptSteps<number> {
  yield* h.send(h.clicks.walk(SIX_WAIT));
  const six = () => livingHealer(h, SIX);
  yield* h.waitUntil(() => six() !== undefined && chebyshev(six()!.position, h.me.position) <= SIX_CLOSE, Infinity);
  yield* feedUpTo(h, SIX, SIX_FIRST_FOODS, { deadline: TO_TWELVE });
  // the 12s comes up to the player here, so the player never goes up to its spawn (user)
  yield* feedFromTile(h, TWELVE, TWELVE_EARLY_FOODS, { at: SPAWN_MEET, deadline: TO_EIGHTEEN });
  yield* h.send(h.clicks.walk(BY_EIGHTEEN_SPAWN));
  yield* feedOnceOut(h, EIGHTEEN, 1, { deadline: lastFreshSpawnClick(18.0), direct: true });
  yield* feedOnceOut(h, TWELVE, foodsOwed(h, TWELVE, TWELVE_FOODS), {
    deadline: () => leaveForFreshSpawn(h, TWENTY_FOUR, 24.0),
    direct: true,
  });
  const twentyFourFoods = twentyFourFirstFoods(firstCall);
  yield* feedOnceOut(h, TWENTY_FOUR, 1, { deadline: lastFreshSpawnClick(24.0), direct: true });
  yield* feedNear(h, TWENTY_FOUR, foodsOwed(h, TWENTY_FOUR, twentyFourFoods), {
    deadline: FIRST_CALL_ENDS,
    reach: CATCH_UP_REACH,
    direct: true,
  });
  yield* landAtOrAfter(h, SIX_RP);
  // the 12s's death by 36.0 brings out the 36s, and the 6s's rp the 54s on 54.0
  for (const [id, foods] of [
    [TWELVE, TWELVE_FOODS],
    [SIX, SIX_FOODS],
    [EIGHTEEN, 1],
    [TWENTY_FOUR, twentyFourFoods],
  ] as const) {
    yield* feedNear(h, id, foodsOwed(h, id, foods), { deadline: FIRST_CALL_ENDS, reach: CATCH_UP_REACH, direct: true });
  }
  yield* h.send(h.clicks.walk(THIRTY_WAIT));
  return twentyFourFoods;
}

/**
 * Feeds the second call, 0 0 1(33) 2/1(39) 1 1: the 30s's and 36s's first foods in their windows, the 18s's rp at 33,
 * and the 24s's 2, or after a 2 food first call 1 at 39, or 2 at 33 when it's beside the player (user). Returns the
 * call.
 */
function* feedSecondCall(
  h: HealerApi,
  firstCall: PoisonFood,
  twentyFourFirst: number,
  tracker: PoisonTracker,
): ScriptSteps<PoisonFood> {
  const call = yield* feedGuessingCall(h, [THIRTY, 30.0], firstCall);
  const toThirtySix = () => leaveForFreshSpawn(h, THIRTY_SIX, 36.0);
  yield* bringOutReserves(h, SIX_BY_FIFTY_FOUR, toThirtySix, tracker);
  const near = { deadline: toThirtySix, reach: SECOND_CALL_REACH, direct: true } as const;
  yield* landAtOrAfter(h, EIGHTEEN_RP);
  yield* feedNear(h, EIGHTEEN, foodsOwed(h, EIGHTEEN, EIGHTEEN_FOODS), near);
  const twentyFourTotal = twentyFourFirst + (twentyFourFirst === 1 ? 2 : 1);
  const besideEarly = twentyFourFirst === 2 && healerNear(h, TWENTY_FOUR, NEXT_TO);
  // spaced foods poison longer, so after a 1 food first call the second rp waits for 39 too
  if (twentyFourFirst === 1 || besideEarly) {
    yield* feedNear(h, TWENTY_FOUR, foodsOwed(h, TWENTY_FOUR, besideEarly ? twentyFourTotal + 1 : 2), near);
  }
  yield* h.send(h.clicks.walk(SPAWN_SIDE));
  yield* feedOnceOut(h, THIRTY_SIX, 1, { deadline: lastFreshSpawnClick(36.0), direct: true });
  yield* bringOutReserves(h, SIX_BY_FIFTY_FOUR, LEAVE_FOR_RESTOCK, tracker);
  if (!besideEarly) {
    yield* landAtOrAfter(h, TWENTY_FOUR_RP);
  }
  // one by the dispenser's way, e.g. on the collector west of the cannon, gets its rp on the way (user)
  const onTheWay = towardTheDispenser(h, TWENTY_FOUR);
  yield* feedNear(h, TWENTY_FOUR, foodsOwed(h, TWENTY_FOUR, twentyFourTotal), {
    deadline: onTheWay ? RP_ON_THE_WAY_BY : LEAVE_FOR_RESTOCK,
    reach: onTheWay ? Infinity : SECOND_CALL_REACH,
    direct: true,
  });
  return call;
}

// whether the healer stands south-west of the player, toward the dispenser
function towardTheDispenser(h: HealerApi, id: number): boolean {
  const healer = livingHealer(h, id);
  return healer !== undefined && healer.position.y < h.me.position.y && healer.position.x <= h.me.position.x;
}

/**
 * Restocks: destroys other food on the way, takes the call 3 times and stocks up, which leaves a few of each food in case
 * the call changes (user). Then walks back south-east of the cannon.
 */
function* restock(h: HealerApi, call: PoisonFood): ScriptSteps {
  yield* h.send(h.clicks.walk(HEALER_DISPENSER));
  yield* destroyOtherFood(h);
  // around the cannon once the 30s or 36s could follow, or it misses the reds
  yield* toTheDispenserAround(h, [THIRTY, THIRTY_SIX], Infinity);
  for (let take = 0; take < RESTOCK_TAKES; take++) {
    yield* h.takePoison(call);
  }
  yield* h.stockPoison();
}

// the 30s and 36s far off the cannon
function wanderers(h: HealerApi): number[] {
  return [THIRTY, THIRTY_SIX].filter((id) => {
    const healer = livingHealer(h, id);
    return healer !== undefined && chebyshev(healer.position, EAST_LAUNCHER) > FAR_OFF;
  });
}

/**
 * Walks back south-east of the cannon, watching for wanderers, which can come into view on the way. On seeing one it
 * calls the late end and feeds the followers.
 */
function* backFromRestock(h: HealerApi): ScriptSteps<number[]> {
  yield* h.send(h.clicks.walk(OUT_OF_SPAWN_SIGHT));
  const back = () => sameTile(h.me.position, OUT_OF_SPAWN_SIGHT) || h.time >= LEAVE_WANDERER - TICK / 2;
  yield* h.waitUntil(() => wanderers(h).length > 0 || back(), Infinity);
  const wandering = wanderers(h);
  if (wandering.length > 0) {
    h.chat(LATE_CALL);
    yield* feedFollowersNow(h, wandering);
    yield* h.send(h.clicks.walk(OUT_OF_SPAWN_SIGHT));
  }
  return wandering;
}

// Feeds the wanderers that followed the player some of their foods by the dispenser, then heads back for the 54s. The
// player sees each rp through, since one left to spray it wanders off unfed (user).
function* feedFollowersNow(h: HealerApi, wandering: readonly number[]): ScriptSteps {
  for (const id of wandering) {
    const healer = livingHealer(h, id);
    if (healer !== undefined && follows(h, healer)) {
      const foods = Math.min(WANDERER_FOODS_NOW, codedFoods(h, id, MOST_LATE_FOODS, LATE_END));
      yield* feedUpTo(h, id, foods);
    }
  }
}

// how far a healer is from the launcher, which shoots reds at the nearest
function fromLauncher(h: HealerApi, id: number): number {
  const healer = livingHealer(h, id);
  return healer === undefined ? Infinity : chebyshev(healer.position, EAST_LAUNCHER);
}

// the fewest of the code's foods that let poison kill the healer by the goal, else all of them
function codedFoods(h: HealerApi, id: number, most: number, goal = GOAL_END): number {
  const healer = livingHealer(h, id);
  return healer === undefined ? 0 : foodsToDieBy(healer, most, h.game.tick, goal);
}

/**
 * Feeds the code's last foods to whichever of the 30s and 36s is farther from the cannon, up to the 36s's 5 or the 30s's
 * 4, as many as it needs to die by the goal. The other, nearest the launcher, takes most of the reds, so it only gets a
 * tag (user). Then spams the 54s. With wanderers, it tags the other one and spams the 54s first, then finishes the
 * wanderers for 72.0. Foods after the spam come after the cape's stall, so the player guesses a changed call.
 */
function* feedLastFoods(h: HealerApi, wandering: readonly number[], restocked: PoisonFood): ScriptSteps {
  yield* h.waitUntil(() => sameTile(h.me.position, OUT_OF_SPAWN_SIGHT) || h.time >= BACK_BY, Infinity);
  // the 54s picks a player it sees as it spawns, which should be the main (recordings)
  yield* h.waitUntilTime(FIFTY_FOUR_TARGETS);
  // the 2nd attacker's "rp me" for a 30s or 36s it brings to the cannon rules out 69.0 too (user)
  const late = () => wandering.length > 0 || rpCalledBy(h, "attacker");
  const goal = () => (late() ? LATE_END : GOAL_END);
  const [coded, tagged] =
    fromLauncher(h, THIRTY_SIX) >= fromLauncher(h, THIRTY) ? [THIRTY_SIX, THIRTY] : [THIRTY, THIRTY_SIX];
  const tags = wandering.length > 0 ? [coded, tagged].filter((id) => !wandering.includes(id)) : [tagged];
  const most = coded === THIRTY_SIX ? THIRTY_SIX_FOODS : THIRTY_FOODS;
  const foods = wandering.length > 0 ? 0 : codedFoods(h, coded, most, goal());
  if (wandering.length === 0) {
    h.note(`coded the ${coded === THIRTY_SIX ? "36s" : "30s"} after the restock`);
  }
  const codedBy = foodsEaten(h, coded) + foods;
  const taggedBy = new Map(tags.map((id) => [id, foodsEaten(h, id) + TAG]));
  // the 54s's spam starts once it settles, and the others get the rest after it (user)
  const comes = () => fiftyFourSettled(h);
  // an attacker bringing the coded healer to the cannon keeps it from the player until then (user)
  if (!comingToTheCannon(h, coded)) {
    yield* stopWhen(comes, feedUpTo(h, coded, foods));
  }
  for (const id of tags) {
    yield* feedUpTo(h, id, TAG, { deadline: TAG_BY });
  }
  const food = guessPoison(h, restocked);
  yield* spamFiftyFour(h, { coded, codedBy, goal: goal(), food });
  for (const id of wandering) {
    yield* feedUpTo(h, id, codedFoods(h, id, MOST_LATE_FOODS, LATE_END), { food });
  }
  if (wandering.length === 0) {
    yield* feedUpTo(h, coded, codedBy - foodsEaten(h, coded), { food });
  }
  for (const [id, by] of taggedBy) {
    yield* feedUpTo(h, id, by - foodsEaten(h, id), { food });
  }
}

interface Spam {
  readonly coded: number;
  readonly codedBy: number;
  readonly goal: number;
  readonly food: () => PoisonFood;
}

// Spams the 54s once it settles, breaking off for the coded healer's foods as an attacker brings it in reach (user)
function* spamFiftyFour(h: HealerApi, { coded, codedBy, goal, food }: Spam): ScriptSteps {
  yield* feedRpsUntilSettled(h, goal, food);
  const call = yield* h.hearCall();
  const spamBy = foodsEaten(h, FIFTY_FOUR) + codedFoods(h, FIFTY_FOUR, h.me.count(call), goal);
  const codedComes = () => {
    const healer = livingHealer(h, coded);
    return (
      healer !== undefined &&
      foodsEaten(h, coded) < codedBy &&
      broughtByAttacker(h, healer) &&
      chebyshev(healer.position, h.me.position) <= RP_REACH
    );
  };
  while (yield* stopWhen(codedComes, feedUpTo(h, FIFTY_FOUR, spamBy - foodsEaten(h, FIFTY_FOUR)))) {
    yield* feedUpTo(h, coded, codedBy - foodsEaten(h, coded), { food });
  }
}

// whether an attacker lures the healer, out of the player's reach, as it heads for the cannon
function comingToTheCannon(h: HealerApi, id: number): boolean {
  const healer = livingHealer(h, id);
  return healer !== undefined && broughtByAttacker(h, healer) && chebyshev(healer.position, h.me.position) > RP_REACH;
}

// The attackers share the launcher's tile with the shooters, so the 2nd attacker's "rp me" tells its lure apart
function broughtByAttacker(h: HealerApi, healer: HealerView): boolean {
  return rpCalledBy(h, "attacker") && luredOntoRole(h, healer, "attacker");
}

// Feeds the rps by the player, one food at a time to the one poison kills last, while the 54s paths to its lure spot
// (user). The 54s and rps poison kills by the goal are left out.
function* feedRpsUntilSettled(h: HealerApi, goal: number, food: () => PoisonFood): ScriptSteps {
  const gone = () => h.game.healersOut >= FIFTY_FOUR && livingHealer(h, FIFTY_FOUR) === undefined;
  const settled = () => fiftyFourSettled(h) || gone();
  const deaths = (healer: HealerView) => deathAfter(healer, 0, h.game.tick);
  while (!settled()) {
    const [rp] = h.game.healers
      .filter((healer) => !healer.dying && healer.id !== FIFTY_FOUR && deaths(healer) > goal)
      .filter((healer) => chebyshev(healer.position, h.me.position) <= RP_REACH)
      .sort((a, b) => deaths(b) - deaths(a));
    const tick = h.game.tick;
    if (rp !== undefined) {
      yield* stopWhen(settled, feedUpTo(h, rp.id, 1, { food }));
    }
    // e.g. none of the food left ends the feed at once
    if (h.game.tick === tick) {
      yield* h.wait();
    }
  }
}

// Whether the 54s has settled on its lure spot (its next step is blocked) or sprayed its target. The player feeds the rps
// while it paths there (user).
function fiftyFourSettled(h: HealerApi): boolean {
  const healer = livingHealer(h, FIFTY_FOUR);
  return healer !== undefined && (sameTile(healer.nextPosition, healer.position) || healer.sprayed !== null);
}
