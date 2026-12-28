import {
  healerScript,
  tile,
  type HealerApi,
  type HealerView,
  type PoisonFood,
  type ScriptSteps,
  type Tile,
} from "ba-sim";
import { sameTile, TICK, waveTick, eachTick, stopWhen, typedTime } from "ba-sim/utils/basics";
import { guessPoison, heardChat } from "ba-sim/utils/calls";
import {
  destroyOtherFood,
  destroyVial,
  feedAroundRunners,
  inNarnia,
  killLateHealers,
  lastDeathTickWithFoods,
  playCode,
  takeThenStock,
  type CodePlay,
  type CodeStep,
  stockFirstCall,
} from "ba-sim/utils/healer";
import { waitOffRunnerPaths } from "ba-sim/utils/movement";
import {
  foodsEaten,
  hideForSpawn,
  livingHealer,
  luredOntoRole,
  poisonTracker,
  spawnHideDue,
  expectFood,
} from "ba-sim/utils/penance";
import {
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
  type XSevenCode,
  W7_X_FOODS,
  feedXSevenWestRp,
  playXSevenReserves,
  xSevenWestRpCalled,
} from "ba-sim/presets";
import { AWAIT_SPAWN, CANNON_CUBBY, HEALER_DISPENSER, SPAWN_MEET } from "ba-sim/tiles";

/** Which code to play, besides its steps. */
interface XPlay extends CodePlay {
  readonly code: XSevenCode;
}

/**
 * 2x: 2(27) 6 6 1 // 0 0 0 1 1-3 9 11, 66.0 end. 3x (toggle): 2(27) 6 6 2 // 0 0 0 1 3 10 12, 63.6 end.
 * Type the end at the call change for main's cape, e.g. "63". Full restock leaves extra food for the 42s.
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
    expectFood(h, W7_X_FOODS);
    h.keepCalling();
    const code = threeX ? X_SEVEN_THREE_X : X_SEVEN_TWO_X;
    yield* stockFirstCall(h, code.takes);
    for (const { at, to } of code.runUp) {
      yield* h.waitUntilTime(at);
      yield* h.startWalking(to);
    }
    const play: XPlay = {
      code,
      foods: new Map(),
      endTick: waveTick(code.end),
      tracker: poisonTracker(),
      hold: () => holdSpot(h, play),
    };
    const count = () => play.tracker.update(h.game.tick, h.game.healers);
    yield* eachTick(count, playWave(h, play));
    yield* waitOffRunnerPaths(h, () => h.game.runnersLeft === 0);
  },
});

// stand here for the 18s, and as the 54s spawns so you can spam it without right clicks
const NORTH_SPOT = tile(45, 42);
// beside the cubby (42,31), 6s waits here for its rp
const BY_THE_CUBBY = tile(43, 32);
const CALL_CHANGE = 30.0;

// which tile to feed fresh healers from, uses the 54s's tile while it's out and needs food
function holdSpot(h: HealerApi, play: CodePlay): Tile {
  const spots: [number, Tile][] = [
    [16.8, SPAWN_MEET],
    [22.8, NORTH_SPOT],
    [24.6, AWAIT_SPAWN],
    [CALL_CHANGE, BY_THE_CUBBY],
    [42.0, CANNON_CUBBY],
  ];
  const early = spots.find(([until]) => h.time < until - TICK / 2)?.[1];
  return early ?? (fiftyFourOut(h, play) ? NORTH_SPOT : SPAWN_MEET);
}

function fiftyFourOut(h: HealerApi, play: CodePlay): boolean {
  const last = livingHealer(h, 7);
  return last !== undefined && last.foodsEaten < (play.foods.get(7) ?? 0);
}

const [SIX, TWELVE, EIGHTEEN] = [1, 2, 3];
const TWENTY_FOUR = 4;
// before main capes at 56.4 (2x) or 54.0 (3x), so they can pick a later one
const LATE_CALL_BEFORE_END = 10.2;

function* playWave(h: HealerApi, play: XPlay): ScriptSteps {
  const firstCall = yield* h.hearCall();
  let rpOnTime = false;
  // when your foods landed, by healer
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
  // rp can land on the last tick of the steps
  watchRp();
  if (rpOnTime) {
    // head to the dispenser before the call changes
    yield* h.startWalking(HEALER_DISPENSER);
  }
  yield* h.waitUntilTime(CALL_CHANGE);
  watchRp();
  yield* eachTick(watchFoods, rpSixAfterChange(h, firstCall as PoisonFood, rpOnTime));
  watchFoods();
  const reserves = planXSevenReserves(h, fed);
  const last = reserves.spawns.at(-1)!;
  // main capes on a late last spawn, or for the code's end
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
  // next call in a late wave needs a restock
  yield* killLateHealers(h);
}

function* playFirstCall(h: HealerApi, play: XPlay): ScriptSteps {
  yield* playCode(h, play, xSevenFirstCall(play.code));
  yield* playCode(h, play, xSevenFirstCallEnd(play.code, behindOnTwelveOrEighteen(h)));
}

const FIRST_CALL_FOODS = 6;

// 12s or 18s is alive and hasn't had all its food
function behindOnTwelveOrEighteen(h: HealerApi): boolean {
  return [TWELVE, EIGHTEEN].some((id) => {
    const healer = livingHealer(h, id);
    return healer !== undefined && healer.foodsEaten < FIRST_CALL_FOODS;
  });
}

/**
 * Rp the 6s with a guess at the new call if the first rp landed on or after the call change (wrong food), or didn't
 * land at all.
 */
function* rpSixAfterChange(h: HealerApi, firstCall: PoisonFood, rpOnTime: boolean): ScriptSteps {
  const six = livingHealer(h, SIX);
  if (rpOnTime || six === undefined) {
    return;
  }
  h.note("rp'd the 6s after the call change");
  yield* feedAroundRunners(h, SIX, 1, { food: guessPoison(h, firstCall), deadline: CALL_CHANGE + 6.0 });
}

const STOCKED_SLOTS = 7;

/**
 * Destroy the vial on the way, and all other food once the call changes. Fill up on the call. If you'll need food after
 * the next change, leave 7 slots for a stock.
 */
function* restock(h: HealerApi, stock: () => boolean, end: number): ScriptSteps {
  yield* h.startWalking(HEALER_DISPENSER);
  yield* destroyVial(h);
  const call = yield* h.hearCall();
  yield* destroyOtherFood(h);
  yield* takeThenStock(h, call, stock() ? STOCKED_SLOTS : 0);
  callLateRestock(h, end);
  yield* h.startWalking(CANNON_CUBBY);
}

// leave the dispenser at this time if the restock was on time
const ON_TIME_RESTOCK = 39.0;

/**
 * Type a rough end if the restock runs late so main picks a longer cape, e.g. "69+" or "72+" for 2x. No need if you
 * already called a late spawn.
 */
function callLateRestock(h: HealerApi, end: number): void {
  const late = h.time - ON_TIME_RESTOCK;
  if (late < TICK / 2 || heardChat(h, /sp$/, { role: "healer" })) {
    return;
  }
  h.chat(`${typedTime(waveTick(end + (late < TICK * 1.5 ? 3.0 : 6.0)))}+`);
}

/**
 * Checks each tick whether the last spawn will be later than you called, going by your own foods, and types it again
 * (e.g. "66sp") so main doesn't cape too early.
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

const FORTY_TWO = 5;

/**
 * Type the earliest end if it's past 66.0, e.g. "69+", so main picks a longer cape. Don't count the 42s, reds kill it.
 * No need if you already called something.
 */
function callIfLate(h: HealerApi, play: XPlay): void {
  if (heardChat(h, /(sp|\+)$/, { role: "healer" })) {
    return;
  }
  const owed = ({ id, foodsEaten }: HealerView) => Math.max(0, (play.foods.get(id) ?? 0) - foodsEaten);
  const end = lastDeathTickWithFoods(h, owed, ({ id }) => id === FORTY_TWO);
  if (end > play.endTick) {
    h.chat(`${typedTime(end)}+`);
  }
}

// go down x=43 to the 42s and 24s, east of the cannon
const DOWN_THE_EAST_SIDE = tile(43, 33);
const FORTY_EIGHT = 48.0;

// main capes for this if you go west for the 24s after the reserves
const WEST_RP_END = 72.0;

/**
 * Rescues and the 24s's rp, then the reserves. If an attacker calls the 24s on the west side, don't chase it, or the
 * reserves are all late. Go to it after the 54s, and type "72+" so the call holds until then.
 */
function* playSecondCall(h: HealerApi, play: XPlay, { spawns, rescues }: XSevenReservePlan): ScriptSteps {
  const [first, , last] = spawns as [number, number, number];
  const west = yield* stopWhen(() => xSevenWestRpCalled(h), rpTwentyFour(h, play, first, rescues));
  if (west) {
    // no more until you go west
    play.foods.set(TWENTY_FOUR, foodsEaten(h, TWENTY_FOUR));
    h.chat(`${typedTime(waveTick(WEST_RP_END))}+`);
    yield* hideForSpawn(h, first, CANNON_CUBBY);
  }
  const foods = yield* fifthFoods(h, first, play);
  const more = yield* playFifthFirst(h, play, spawns, foods);
  const end = Math.max(play.code.end, last + 12.0);
  const steps = xSevenReserves(play.code, spawns, end, more);
  const fortyTwo = first < FORTY_EIGHT - TICK / 2;
  if (west) {
    yield* playXSevenReserves(h, play, steps.slice(0, -1), fortyTwo);
    yield* feedXSevenWestRp(h);
  }
  yield* playXSevenReserves(h, play, west ? steps.slice(-1) : steps, fortyTwo);
}

/**
 * Rescues, then the 24s's rp. If there's a 42 spawn and you're in its los or headed there, hide in time, then finish the
 * rp before feeding the 42s.
 */
function* rpTwentyFour(h: HealerApi, play: XPlay, first: number, rescues: readonly CodeStep[]): ScriptSteps {
  const twentyFour = { ...X_SEVEN_TWENTY_FOUR_STEP, until: first + 3.6 };
  const before = [...rescues, twentyFour];
  if (first >= FORTY_EIGHT - TICK / 2) {
    yield* playCode(h, play, before);
  } else if (twentyFourDownSouth(h)) {
    // comes up x=43 to you after spawning, no need to chase it through the middle
    yield* playCode(h, play, rescues);
    yield* hideForSpawn(h, first, CANNON_CUBBY);
    yield* h.walkTo(DOWN_THE_EAST_SIDE);
    yield* playCode(h, play, [{ ...twentyFour, from: first }]);
  } else if (yield* stopWhen(() => spawnHideDue(h, first, hideSpot(h)), playCode(h, play, before))) {
    yield* hideForSpawn(h, first, hideSpot(h));
    // foods from these steps are already counted, so just feed what's still owed
    yield* playCode(
      h,
      play,
      before.map((step) => ({ ...step, foods: 0, from: first })),
    );
  }
}

const CANNON_X = 41;
// a 24s north of here (by the cubby) is worth chasing
const SOUTH_OF_THE_CUBBY_Y = 36;

// a 24s down by the 42 spawn comes up the east side to you
function twentyFourDownSouth(h: HealerApi): boolean {
  const twentyFour = livingHealer(h, TWENTY_FOUR);
  return (
    twentyFour !== undefined &&
    twentyFour.position.x >= CANNON_X &&
    twentyFour.position.y >= SOUTH_OF_THE_CUBBY_Y &&
    h.game.healerSpawnCanSee(twentyFour.position)
  );
}

// Hide from a 42 spawn on whichever side of the cannon the 24s is. From (42,31) keep going down x=43. On the west side,
// stop just out of los, then go through the middle.
function hideSpot(h: HealerApi): Tile {
  const twentyFour = livingHealer(h, TWENTY_FOUR);
  const west = twentyFour !== undefined && twentyFour.position.x < CANNON_X && !h.game.healerSpawnCanSee(h.me.position);
  return west ? h.me.position : CANNON_CUBBY;
}

const UNLURED_FORTY_EIGHT_FOODS = 5;

/**
 * How many foods the 5th needs. If there was no 42 and it isn't on def, it won't get reds, so it needs more than the
 * code's 2 or 3.
 */
function* fifthFoods(h: HealerApi, first: number, { code }: XPlay): ScriptSteps<number> {
  const [codeFoods] = code.reserveFoods;
  if (first < FORTY_EIGHT - TICK / 2) {
    return codeFoods;
  }
  // can see its target a tick after it spawns
  yield* h.waitUntilTime(first + TICK);
  const fifth = h.game.healer(FORTY_TWO);
  const onDefender = fifth !== undefined && luredOntoRole(h, fifth, "defender");
  return fifth === undefined || fifth.spawnedOn < waveTick(FORTY_EIGHT) || onDefender
    ? codeFoods
    : Math.max(codeFoods, UNLURED_FORTY_EIGHT_FOODS);
}

// if the 42s's first food is this late, don't feed it more before the 48s. 46.8 was too strict for the 63.6 end
const LATE_FORTY_TWO = 47.4;
// go up x=45 to the 48s
const UP_THE_EAST_SIDE = tile(45, 37);

/**
 * Feed the 5th its first food, returns how many it needs before the 48s. If the 42s's was late, stop there and run up
 * x=45 to meet the 48s. If it sprays you, it relures onto runners to the south while you block it.
 * Any foods you skipped are made up later.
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
