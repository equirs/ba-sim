import {
  healerScript,
  sameTile,
  TICK,
  tile,
  waveTick,
  type HealerApi,
  type HealerView,
  type PoisonFood,
  type ScriptSteps,
  type Tile,
} from "ba-sim";
import {
  destroyOtherFood,
  destroyVial,
  eachTick,
  feedAroundRunners,
  guessPoison,
  heardChat,
  hideForSpawn,
  inNarnia,
  killLateHealers,
  lastDeathWithFoods,
  livingHealer,
  luredOntoRole,
  playCode,
  poisonTracker,
  spawnHideDue,
  stopWhen,
  takeThenStock,
  typedTime,
  waitOffRunnerPaths,
  xSevenEndCall,
  X_SEVEN_THREE_X,
  X_SEVEN_TWENTY_FOUR_STEP,
  X_SEVEN_TWO_X,
  xSevenFirstCall,
  xSevenFirstCallEnd,
  xSevenFortyTwoFirst,
  xSevenReserves,
  planXSevenReserves,
  X_SEVEN_CODE_SPAWNS,
  X_SEVEN_LATEST_SPAWN,
  xSevenLastSpawn,
  type FoodTicks,
  type XSevenReservePlan,
  type CodePlay,
  type XSevenCode,
} from "ba-sim/strats";
import { HEALER_DISPENSER, SPAWN_MEET } from "ba-sim/tiles";

// The tile north, for the 18s, and taken as the 54s spawns, so the player can spam it there without right clicks, then
// back (user)
const NORTH_SPOT = tile(45, 42);
const TWENTY_FOUR_SPOT = tile(43, 43);
const CANNON_X = 41;
// beside the cubby (42,31), where the 6s waits for its rp (user)
const BY_THE_CUBBY = tile(43, 32);
// the way back up from the dispenser, east of the cannon and out of the 42 spawn's sight (user)
const EAST_SIDE = tile(42, 31);
// a 24s north of this, by the cubby, is worth the chase
const SOUTH_OF_THE_CUBBY_Y = 36;
// the way down x=43 to the 42s and 24s, east of the cannon (recording)
const DOWN_THE_EAST_SIDE = tile(43, 33);
const CALL_CHANGE = 30.0;
const SIX = 1;
const TWELVE = 2;
const EIGHTEEN = 3;
const FIRST_CALL_FOODS = 6;
const TWENTY_FOUR = 4;
const FORTY_TWO = 5;
// a 42s first fed this late gets no more foods before the 48s (user); 46.8 cost most 63.6 ends (200 seeds)
const LATE_FORTY_TWO = 47.4;
// on the way up x=45 to the 48s's hold (recording)
const UP_THE_EAST_SIDE = tile(45, 37);
const FORTY_EIGHT = 48.0;
const UNLURED_FORTY_EIGHT_FOODS = 5;
// before the main's cape on 56.4 (2x) or 54.0 (3x), so they can pick a later one (user)
const LATE_CALL_BEFORE_END = 10.2;
const STOCKED_SLOTS = 7;
// the healer player leaves the dispenser then after an on-time restock
const ON_TIME_RESTOCK = 39.0;

/** The code the healer plays, besides its steps. */
interface XPlay extends CodePlay {
  readonly code: XSevenCode;
}

/**
 * Returns the 5th's foods once it's out: with no 42 spawn, one that doesn't lure onto the defender gets no reds, so it
 * needs more than the code's 2 or 3 (user).
 */
function* fifthFoods(h: HealerApi, first: number, { code }: XPlay): ScriptSteps<number> {
  const [codeFoods] = code.reserveFoods;
  if (first < FORTY_EIGHT - TICK / 2) {
    return codeFoods;
  }
  // its target shows a tick after the spawn
  yield* h.waitUntilTime(first + TICK);
  const fifth = h.game.healer(FORTY_TWO);
  const onDefender = fifth !== undefined && luredOntoRole(h, fifth, "defender");
  return fifth === undefined || fifth.spawnedOn < waveTick(FORTY_EIGHT) || onDefender
    ? codeFoods
    : Math.max(codeFoods, UNLURED_FORTY_EIGHT_FOODS);
}

// The tile out of a 42 spawn's sight on the side of the cannon the 24s is on: from (42,31) the player goes on down the x=43
// column (user), and west of it they stop short of the sight and go on through the middle
function hideSpot(h: HealerApi): Tile {
  const twentyFour = livingHealer(h, TWENTY_FOUR);
  const west = twentyFour !== undefined && twentyFour.position.x < CANNON_X && !h.game.healerSpawnCanSee(h.me.position);
  return west ? h.me.position : EAST_SIDE;
}

// a 24s down by the 42 spawn, which comes up the east side to the player by itself
function twentyFourDownSouth(h: HealerApi): boolean {
  const twentyFour = livingHealer(h, TWENTY_FOUR);
  return (
    twentyFour !== undefined &&
    twentyFour.position.x >= CANNON_X &&
    twentyFour.position.y >= SOUTH_OF_THE_CUBBY_Y &&
    h.game.healerSpawnCanSee(twentyFour.position)
  );
}

function fiftyFourOut(h: HealerApi, play: CodePlay): boolean {
  const last = livingHealer(h, 7);
  return last !== undefined && last.foodsEaten < (play.foods.get(7) ?? 0);
}

// the tile to feed fresh healers from, by the time, and the 54s's tile while it's out and owed food
function holdSpot(h: HealerApi, play: CodePlay): Tile {
  const spots: [number, Tile][] = [
    [16.8, SPAWN_MEET],
    [22.8, NORTH_SPOT],
    [24.6, TWENTY_FOUR_SPOT],
    [CALL_CHANGE, BY_THE_CUBBY],
    [42.0, EAST_SIDE],
  ];
  const early = spots.find(([until]) => h.time < until - TICK / 2)?.[1];
  return early ?? (fiftyFourOut(h, play) ? NORTH_SPOT : SPAWN_MEET);
}

/**
 * Destroys the vial on the way, then once the call changes all other food, and fills the inventory with the call (user).
 * With food needed after the next call change, it leaves 7 slots for a stock, which fills them with each food in turn
 * (user).
 */
function* restock(h: HealerApi, stock: () => boolean, end: number): ScriptSteps {
  yield* h.send(h.clicks.walk(HEALER_DISPENSER));
  yield* destroyVial(h);
  const call = yield* h.hearCall();
  yield* destroyOtherFood(h);
  yield* takeThenStock(h, call, stock() ? STOCKED_SLOTS : 0);
  callLateRestock(h, end);
  yield* h.send(h.clicks.walk(EAST_SIDE));
}

/**
 * Types a rough end once a restock runs late, which rarely leaves an on-time end (2x code, 400 seeds: 58% by 66.0 leaving
 * on 39.0, 27% on 39.6, none later), so the main picks a longer cape for the reds (user), e.g. "69+" or "72+" for the 2x
 * code. A late spawn's call already told them.
 */
function callLateRestock(h: HealerApi, end: number): void {
  const late = h.time - ON_TIME_RESTOCK;
  if (late < TICK / 2 || heardChat(h, /sp$/, { role: "healer" })) {
    return;
  }
  h.chat(`${typedTime(waveTick(end + (late < TICK * 1.5 ? 3.0 : 6.0)))}+`);
}

/**
 * Rps the 6s with a guess at the new call when its rp landed on the call change or later, which is the wrong food then,
 * or never landed (user).
 */
function* rpSixAfterChange(h: HealerApi, firstCall: PoisonFood, rpOnTime: boolean): ScriptSteps {
  const six = livingHealer(h, SIX);
  if (rpOnTime || six === undefined) {
    return;
  }
  h.note("rp'd the 6s after the call change");
  yield* feedAroundRunners(h, SIX, 1, { food: guessPoison(h, firstCall), deadline: CALL_CHANGE + 6.0 });
}

/**
 * Types the earliest end the healers' poison and the code's food allow, e.g. "69+", once it's past 66.0, so the main
 * picks a longer cape (user). The 42s isn't counted, since reds kill it. An earlier call already told them.
 */
function callIfLate(h: HealerApi, play: XPlay): void {
  if (heardChat(h, /(sp|\+)$/, { role: "healer" })) {
    return;
  }
  const owed = ({ id, foodsEaten }: HealerView) => Math.max(0, (play.foods.get(id) ?? 0) - foodsEaten);
  const end = lastDeathWithFoods(h, owed, ({ id }) => id === FORTY_TWO);
  if (end > play.end) {
    h.chat(`${typedTime(end)}+`);
  }
}

/**
 * Returns a check to run each tick that types the last spawn again, e.g. "66sp", once the player's own foods can't bring
 * it by the time called, so the main doesn't cape before it (user).
 */
function laterSpawnCaller(h: HealerApi, play: XPlay, fed: FoodTicks, called: number): () => void {
  let last = called;
  return () => {
    const spawn = xSevenLastSpawn(h, fed, (id) => play.foods.get(id) ?? 0);
    if (spawn > last + TICK / 2) {
      last = spawn;
      h.chat(`${typedTime(waveTick(last))}sp`);
    }
  };
}

/**
 * Plays the rescues and the 24s's rp, then the reserves' steps. With a 42 spawn, a player in its sight or headed into it
 * hides in time, then goes on with the rp before the 42s (user).
 */
function* playSecondCall(h: HealerApi, play: XPlay, { spawns, rescues }: XSevenReservePlan): ScriptSteps {
  const [first, , last] = spawns as [number, number, number];
  const twentyFour = { ...X_SEVEN_TWENTY_FOUR_STEP, until: first + 3.6 };
  const before = [...rescues, twentyFour];
  const fortyTwo = first < FORTY_EIGHT - TICK / 2;
  if (!fortyTwo) {
    yield* playCode(h, play, before);
  } else if (twentyFourDownSouth(h)) {
    // the player meets it coming up x=43 after the spawn, instead of chasing it through the middle (recording)
    yield* playCode(h, play, rescues);
    yield* hideForSpawn(h, first, EAST_SIDE);
    yield* h.walkTo(DOWN_THE_EAST_SIDE);
    yield* playCode(h, play, [{ ...twentyFour, from: first }]);
  } else if (yield* stopWhen(() => spawnHideDue(h, first, hideSpot(h)), playCode(h, play, before))) {
    yield* hideForSpawn(h, first, hideSpot(h));
    // the steps' foods are counted already, so these go on with what's still owed
    yield* playCode(
      h,
      play,
      before.map((step) => ({ ...step, foods: 0, from: first })),
    );
  }
  const foods = yield* fifthFoods(h, first, play);
  const more = yield* playFifthFirst(h, play, spawns, foods);
  const end = Math.max(play.code.end, last + 12.0);
  yield* playCode(h, play, xSevenReserves(play.code, spawns, end, more));
}

/**
 * Plays the 5th's first food, and returns its foods still to come before the 48s. A 42s first fed late gets no more, and
 * the player runs up x=45 to meet the 48s, so one that sprays them relures onto runners to the south while they block it
 * (user). Its other foods stay owed for later catch-ups.
 */
function* playFifthFirst(h: HealerApi, play: XPlay, spawns: readonly number[], foods: number): ScriptSteps<number> {
  yield* playCode(h, play, [xSevenFortyTwoFirst(spawns)]);
  const fortyTwo = spawns[0]! < FORTY_EIGHT - TICK / 2;
  const fed = (livingHealer(h, FORTY_TWO)?.foodsEaten ?? 0) > 0;
  if (!fortyTwo || !fed || h.time < LATE_FORTY_TWO - TICK / 2) {
    return foods - 1;
  }
  play.foods.set(FORTY_TWO, foods);
  if (h.me.position.y < UP_THE_EAST_SIDE.y) {
    yield* h.walkTo(UP_THE_EAST_SIDE);
  }
  return 0;
}

// a 12s or 18s alive that hasn't eaten the code's foods
function behindOnTwelveOrEighteen(h: HealerApi): boolean {
  return [TWELVE, EIGHTEEN].some((id) => {
    const healer = livingHealer(h, id);
    return healer !== undefined && healer.foodsEaten < FIRST_CALL_FOODS;
  });
}

function* playFirstCall(h: HealerApi, play: XPlay): ScriptSteps {
  yield* playCode(h, play, xSevenFirstCall(play.code));
  yield* playCode(h, play, xSevenFirstCallEnd(play.code, behindOnTwelveOrEighteen(h)));
}

function* playWave(h: HealerApi, play: XPlay): ScriptSteps {
  const firstCall = yield* h.hearCall();
  let rpOnTime = false;
  // the player's foods, each landing on the tick the count goes up
  const fed = new Map<number, number[]>();
  const watchFoods = () =>
    h.game.healers.forEach(({ id, foodsEaten }) => {
      const ticks = fed.get(id) ?? [];
      ticks.push(...Array<number>(Math.max(0, foodsEaten - ticks.length)).fill(h.game.tick));
      fed.set(id, ticks);
    });
  const watchRp = () => {
    const six = h.game.healer(SIX);
    rpOnTime ||= h.time < CALL_CHANGE + TICK / 2 && (six?.foodsEaten ?? 0) >= 2;
  };
  const { sixFrom } = play.code;
  if (sixFrom !== undefined) {
    yield* h.waitUntil(() => sameTile(h.me.position, sixFrom), Infinity);
  }
  yield* eachTick(() => (watchRp(), watchFoods()), playFirstCall(h, play));
  // the rp can land on the steps' last tick
  watchRp();
  if (rpOnTime) {
    // on the way to restock before the call changes
    yield* h.send(h.clicks.walk(HEALER_DISPENSER));
  }
  yield* h.waitUntilTime(CALL_CHANGE);
  watchRp();
  yield* eachTick(watchFoods, rpSixAfterChange(h, firstCall as PoisonFood, rpOnTime));
  watchFoods();
  const reserves = planXSevenReserves(h, fed);
  const last = reserves.spawns.at(-1)!;
  // the main capes on a late last spawn instead (user), or for the code's end
  h.chat(last > X_SEVEN_CODE_SPAWNS.at(-1)! ? `${typedTime(waveTick(last))}sp` : xSevenEndCall(play.code.end));
  yield* restock(h, () => last >= X_SEVEN_LATEST_SPAWN - TICK / 2 || inNarnia(h, TWENTY_FOUR), play.code.end);
  let judged = false;
  const callLaterSpawn = laterSpawnCaller(h, play, fed, last);
  const judge = () => {
    watchFoods();
    callLaterSpawn();
    if (!judged && h.time >= play.code.end - LATE_CALL_BEFORE_END - TICK / 2) {
      judged = true;
      callIfLate(h, play);
    }
  };
  yield* eachTick(judge, playSecondCall(h, play, reserves));
  // a late wave's next call needs a restock
  yield* killLateHealers(h);
}

/**
 * The healer's half of W7 X, with the 2x code 2(27) 6 6 1 // 0 0 0 1 1-3 9 11 for a 66.0 end. The 3x code (toggle) is
 * 2(27) 6 6 2 // 0 0 0 1 3 10 12 for 63.6. The player types the end at the call change, e.g. "63", for the main's cape. Both fully
 * restock the second call's food, which leaves food over for the 42s.
 */
export default healerScript({
  id: "w7-x-healer",
  name: "X healer",
  role: "healer",
  waves: [7],
  formats: ["DuoAtt"],
  codes: [
    { text: "W7 2x (42 48 54)\n2(27) 6 6 1\n5x restock\n0 0 0 1 1-3 9 11", end: 66.0 },
    { text: "W7 3x (42 48 54)\n2(27) 6 6 2\n5x restock\n0 0 0 1 3 10 12", end: 63.6, toggle: "threeX" },
  ],
  params: { threeX: { kind: "toggle", label: "3x code", default: false } },
  *run(h, { threeX }) {
    h.keepCalling();
    const code = threeX ? X_SEVEN_THREE_X : X_SEVEN_TWO_X;
    yield* h.send(h.clicks.walk(HEALER_DISPENSER));
    yield* code.overstock(h);
    for (const { at, to } of code.runUp) {
      yield* h.waitUntilTime(at);
      yield* h.send(h.clicks.walk(to));
    }
    const play: XPlay = {
      code,
      foods: new Map(),
      end: waveTick(code.end),
      tracker: poisonTracker(),
      hold: () => holdSpot(h, play),
    };
    const count = () => play.tracker.update(h.game.tick, h.game.healers);
    yield* eachTick(count, playWave(h, play));
    yield* waitOffRunnerPaths(h, () => h.game.runnersLeft === 0);
  },
});
