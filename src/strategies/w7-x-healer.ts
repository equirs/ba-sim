import {
  healerScript,
  sameTile,
  tile,
  type HealerApi,
  type HealerView,
  type PoisonFood,
  type ScriptSteps,
  type Tile,
} from "ba-sim";
import {
  deathFromFoods,
  destroyOtherFood,
  destroyVial,
  doubleOverstock,
  eachTick,
  feedAroundRunners,
  guessPoison,
  hideForSpawn,
  inNarnia,
  killLateHealers,
  lastDeathWithFoods,
  playCode,
  poisonTracker,
  reserveSpawnTimes,
  spawnCheckAfter,
  spawnHideDue,
  stopWhen,
  takeThenStock,
  typedTime,
  waitOffRunnerPaths,
  type CodePlay,
  type CodeStep,
} from "ba-sim/strats";
import { HEALER_DISPENSER } from "ba-sim/tiles";

const TICK = 0.6;
// the run up the east side to the 6s, which the collector brings down x=45 (recording)
const RUN_UP = tile(45, 37);
const TOWARD_THE_SIX = tile(43, 44);
// where the 12s and 48s come to the player (recording)
const HOLD = tile(45, 41);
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
const END = 66.0;
const CALL_CHANGE = 30.0;
// spawn checks come every 6 seconds, and the code's reserves are out by 54.0 (user)
const SPAWN_CHECKS = 6.0;
const CODE_SPAWNS = [42.0, 48.0, 54.0];
const SIX = 1;
const EIGHTEEN = 3;
const TWENTY_FOUR = 4;
// the 18s's first food is due by then (user)
const EIGHTEEN_FED_BY = 20.4;
// a late 18s dies after 48.0 on 6 foods, so 7 make its spawn (user)
const LATE_EIGHTEEN_FOODS = 7;
const FORTY_TWO = 5;
const FORTY_TWO_FOODS = 2;
const FORTY_EIGHT = 48.0;
const UNLURED_FORTY_EIGHT_FOODS = 5;
// before the main's cape on 56.4, so they can pick a later one (user)
const LATE_CALL_AT = 55.8;
const STOCKED_SLOTS = 7;
// the healer player leaves the dispenser then after an on-time restock
const ON_TIME_RESTOCK = 39.0;
// the latest spawn a slow first call healer may hold the last reserve to (user)
const LATEST_SPAWN = 60.0;
// when the second call's foods start landing, after the restock
const RESTOCKED_BY = 39.0;
const RESCUE_BY = 48.0;
const MOST_RESCUE_FOODS = 6;

// The first call, 2(27) 6 6 1: the 6s's first food as it follows the collector, its rp on the cubby (42,31) before the
// call change, even if it may land on the change (user)
const FIRST_CALL: readonly CodeStep[] = [
  { healer: 1, foods: 1, from: 6.0, until: 11.4 },
  // a 12s that roams gets left then, so the player is ready for the 18s (recording)
  { healer: 2, foods: 6, from: 11.4, until: 18.0, hold: true, follow: true, meet: true },
  // its first food is due by 20.4 (user), so a chasing 18s isn't walked away from
  {
    healer: 3,
    foods: 6,
    from: 18.0,
    until: 24.0,
    hold: true,
    follow: true,
    meet: true,
    waitFirst: true,
    chaseLured: true,
    toHold: true,
    stay: true,
  },
  // the 24s comes to the player, wherever a roaming 12s or 18s took them (recording)
  { healer: 4, foods: 1, from: 24.0, until: 26.4, direct: true },
  // the code's last foods on a healer right by the player, which it can easily land (user)
  { owed: true, from: 24.6, until: 25.8, reach: 2, direct: true },
  // then at least 5 on the 12s and 18s, before the 6s's rp (user)
  { owed: true, from: 24.6, until: 29.4, reach: Infinity, minimum: 5, direct: true },
  { healer: 1, foods: 1, from: 24.6, until: CALL_CHANGE, hold: true, reach: 2, alone: true },
];

/**
 * The second call, 0 0 0 1 1-3 9 11, from the reserves' spawns: the 24s first on the way back up the east side, often
 * before the 42s, then 2 on the 42s, which dies mostly to reds, 9 on the 48s and 11 on the 54s, and food left goes on the
 * 42s (user). Runner bumps do little harm in this wave, so the chases go straight for the healers (user).
 */
const TO_HOLD = { toHold: true, stay: true } as const;

function secondCall([first, second, last]: readonly number[], end: number, fifthFoods: number): CodeStep[] {
  return [
    { healer: 5, foods: 1, from: first!, until: second! - TICK, direct: true },
    { healer: 5, foods: fifthFoods - 1, from: first!, until: second! - TICK, direct: true, toHold: true, stay: true },
    { healer: 6, foods: 9, from: second! - TICK, until: last!, hold: true, toHold: true, stay: true },
    { healer: 7, foods: 11, from: last!, until: end, hold: true, reach: 2, follow: true, toHold: true, stay: true },
    { owed: true, from: last!, until: end, reach: Infinity, extra: true },
  ];
}

const TWENTY_FOUR_STEP: CodeStep = { healer: TWENTY_FOUR, foods: 1, from: 39.0, until: 0, direct: true, ...TO_HOLD };

/**
 * Returns the 5th's foods once it's out: with no 42 spawn, one that doesn't lure onto the defender gets no reds, so it
 * needs more than the code's 2 (user).
 */
function* fifthFoods(h: HealerApi, first: number): ScriptSteps<number> {
  if (first < FORTY_EIGHT - TICK / 2) {
    return FORTY_TWO_FOODS;
  }
  // its target shows a tick after the spawn
  yield* h.waitUntilTime(first + TICK);
  const fifth = h.game.healers.find(({ id }) => id === FORTY_TWO);
  const defender = h.game.players("defender")[0]?.position;
  const target = fifth?.target;
  const onDefender = target?.kind === "player" && defender !== undefined && sameTile(target.position, defender);
  return fifth === undefined || fifth.spawnedOn < Math.round(FORTY_EIGHT / TICK) || onDefender
    ? FORTY_TWO_FOODS
    : UNLURED_FORTY_EIGHT_FOODS;
}

// The tile out of a 42 spawn's sight on the side of the cannon the 24s is on: from (42,31) the player goes on down the x=43
// column (user), and west of it they stop short of the sight and go on through the middle
function hideSpot(h: HealerApi): Tile {
  const twentyFour = h.game.healers.find(({ id, dying }) => id === TWENTY_FOUR && !dying);
  const west = twentyFour !== undefined && twentyFour.position.x < CANNON_X && !h.game.healerSpawnCanSee(h.me.position);
  return west ? h.me.position : EAST_SIDE;
}

// a 24s down by the 42 spawn, which comes up the east side to the player by itself
function twentyFourDownSouth(h: HealerApi): boolean {
  const twentyFour = h.game.healers.find(({ id, dying }) => id === TWENTY_FOUR && !dying);
  return (
    twentyFour !== undefined &&
    twentyFour.position.x >= CANNON_X &&
    twentyFour.position.y >= SOUTH_OF_THE_CUBBY_Y &&
    h.game.healerSpawnCanSee(twentyFour.position)
  );
}

function fiftyFourOut(h: HealerApi, play: CodePlay): boolean {
  const last = h.game.healers.find(({ id, dying }) => id === 7 && !dying);
  return last !== undefined && last.foodsEaten < (play.foods.get(7) ?? 0);
}

// the tile to feed fresh healers from, by the time, and the 54s's tile while it's out and owed food
function holdSpot(h: HealerApi, play: CodePlay): Tile {
  const spots: [number, Tile][] = [
    [16.8, HOLD],
    [22.8, NORTH_SPOT],
    [24.6, TWENTY_FOUR_SPOT],
    [CALL_CHANGE, BY_THE_CUBBY],
    [42.0, EAST_SIDE],
  ];
  const early = spots.find(([until]) => h.time < until - TICK / 2)?.[1];
  return early ?? (fiftyFourOut(h, play) ? NORTH_SPOT : HOLD);
}

/**
 * Destroys the vial on the way, then once the call changes all other food, and fills the inventory with the call (user).
 * With food needed after the next call change, it leaves 7 slots for a stock, which fills them with each food in turn
 * (user).
 */
function* restock(h: HealerApi, stock: () => boolean): ScriptSteps {
  yield* h.send(h.clicks.walk(HEALER_DISPENSER));
  yield* destroyVial(h);
  const call = yield* h.hearCall();
  yield* destroyOtherFood(h);
  yield* takeThenStock(h, call, stock() ? STOCKED_SLOTS : 0);
  callLateRestock(h);
  yield* h.send(h.clicks.walk(EAST_SIDE));
}

/**
 * Types a rough end once a restock runs late, which rarely leaves a 66.0 (400 seeds: 58% by 66.0 leaving on 39.0, 27%
 * on 39.6, none later), so the main picks a longer cape for the reds (user). A late spawn's call already told them.
 */
function callLateRestock(h: HealerApi): void {
  const late = h.time - ON_TIME_RESTOCK;
  if (late < TICK / 2 || h.chatMessages.some(({ role, text }) => role === "healer" && text.endsWith("sp"))) {
    return;
  }
  h.chat(late < TICK * 1.5 ? "69+" : "72+");
}

/**
 * Rps the 6s with a guess at the new call when its rp landed on the call change or later, which is the wrong food then,
 * or never landed (user).
 */
function* rpSixAfterChange(h: HealerApi, firstCall: PoisonFood, rpOnTime: boolean): ScriptSteps {
  const six = h.game.healers.find(({ id, dying }) => id === SIX && !dying);
  if (rpOnTime || six === undefined) {
    return;
  }
  h.note("rp'd the 6s after the call change");
  yield* feedAroundRunners(h, SIX, 1, { food: guessPoison(h, firstCall), deadline: CALL_CHANGE + 6.0 });
}

// the fewest second-call foods, landing from the restock on, that make poison kill the healer by the time
function foodsToDieBy(healer: HealerView, fed: readonly number[], time: number): number | null {
  const from = Math.round(RESTOCKED_BY / TICK);
  for (let foods = 1; foods <= MOST_RESCUE_FOODS; foods++) {
    const fedOn = Array.from({ length: foods }, (_, i) => from + i);
    if (deathFromFoods(healer, [...fed, ...fedOn]) * TICK <= time + TICK / 2) {
      return foods;
    }
  }
  return null;
}

/** The reserves' spawn times, and the foods for first call healers that would hold the last spawn past 54.0. */
interface Reserves {
  readonly spawns: number[];
  readonly rescues: CodeStep[];
}

/**
 * Plans the reserves from the deaths of the 6s, 12s and 18s, which the player knows from their own foods. With one reserve a check, the deaths in order have to come by
 * 48.0, 54.0 and 60.0 for the last reserve to be out by 60.0. A healer that misses its time gets the fewest foods that
 * make it, and the rest no more food, which is better saved for healers that need it (user). A late 18s that the code
 * needs for the 48s gets foods up to 7 before 48.0 (user). The 24s gets its second food later, so it isn't counted.
 */
function planReserves(h: HealerApi, fed: ReadonlyMap<number, readonly number[]>): Reserves {
  const living = h.game.healers.filter(({ id, dying }) => id < TWENTY_FOUR && !dying);
  const fedOn = (id: number) => fed.get(id) ?? [];
  const deaths = new Map(living.map((healer) => [healer, deathFromFoods(healer, fedOn(healer.id)) * TICK]));
  const lateEighteen = (fedOn(EIGHTEEN)[0] ?? Infinity) * TICK > EIGHTEEN_FED_BY + TICK / 2;
  const dead = CODE_SPAWNS.length - living.length;
  const rescues: CodeStep[] = [];
  [...deaths.keys()]
    .sort((a, b) => deaths.get(a)! - deaths.get(b)!)
    .forEach((healer, i) => {
      const by = LATEST_SPAWN - SPAWN_CHECKS * (CODE_SPAWNS.length - 1 - dead - i);
      const late = lateEighteen && healer.id === EIGHTEEN && i === 1 - dead && healer.foodsEaten < LATE_EIGHTEEN_FOODS;
      const foods = late
        ? LATE_EIGHTEEN_FOODS - healer.foodsEaten
        : spawnCheckAfter(deaths.get(healer)!) > by + TICK / 2
          ? foodsToDieBy(healer, fedOn(healer.id), by)
          : null;
      if (foods !== null) {
        rescues.push({ healer: healer.id, foods, from: CALL_CHANGE, until: RESCUE_BY, direct: true });
        deaths.set(healer, late ? by - SPAWN_CHECKS : by);
      }
    });
  return { spawns: reserveSpawnTimes([...Array<number>(dead).fill(0), ...deaths.values()], CODE_SPAWNS), rescues };
}

/**
 * Types the earliest end the healers' poison and the code's food allow, e.g. "69+", once it's past 66.0, so the main
 * picks a longer cape (user). The 42s isn't counted, since reds kill it. An earlier call already told them.
 */
function callIfLate(h: HealerApi, play: CodePlay): void {
  if (h.chatMessages.some(({ role, text }) => role === "healer" && (text.endsWith("sp") || text.endsWith("+")))) {
    return;
  }
  const owed = ({ id, foodsEaten }: HealerView) => Math.max(0, (play.foods.get(id) ?? 0) - foodsEaten);
  const end = lastDeathWithFoods(h, owed, ({ id }) => id === FORTY_TWO);
  if (end * TICK > END + TICK / 2) {
    h.chat(`${typedTime(end)}+`);
  }
}

/**
 * Plays the rescues and the 24s's rp, then the reserves' steps. With a 42 spawn, a player in its sight or headed into it
 * hides in time, then goes on with the rp before the 42s (user).
 */
function* playSecondCall(h: HealerApi, play: CodePlay, spawns: readonly number[], rescues: CodeStep[]): ScriptSteps {
  const [first, , last] = spawns as [number, number, number];
  const twentyFour = { ...TWENTY_FOUR_STEP, until: first + 3.6 };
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
  const foods = yield* fifthFoods(h, first);
  yield* playCode(h, play, secondCall(spawns, Math.max(END, last + 12.0), foods));
}

function* playWave(h: HealerApi, play: CodePlay): ScriptSteps {
  const firstCall = yield* h.hearCall();
  let rpOnTime = false;
  // the first call's foods, each landing on the tick the count goes up
  const fed = new Map<number, number[]>();
  const watchFoods = () =>
    h.game.healers.forEach(({ id, foodsEaten }) => {
      const ticks = fed.get(id) ?? [];
      ticks.push(...Array<number>(Math.max(0, foodsEaten - ticks.length)).fill(h.game.tick));
      fed.set(id, ticks);
    });
  const watchRp = () => {
    const six = h.game.healers.find(({ id }) => id === SIX);
    rpOnTime ||= h.time < CALL_CHANGE + TICK / 2 && (six?.foodsEaten ?? 0) >= 2;
  };
  yield* eachTick(() => (watchRp(), watchFoods()), playCode(h, play, FIRST_CALL));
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
  const { spawns, rescues } = planReserves(h, fed);
  const last = spawns.at(-1)!;
  if (last > CODE_SPAWNS.at(-1)!) {
    // the main capes on the last spawn instead (user)
    h.chat(`${typedTime(Math.round(last / TICK))}sp`);
  }
  yield* restock(h, () => last >= LATEST_SPAWN - TICK / 2 || inNarnia(h, TWENTY_FOUR));
  let judged = false;
  const judge = () => {
    if (!judged && h.time >= LATE_CALL_AT - TICK / 2) {
      judged = true;
      callIfLate(h, play);
    }
  };
  yield* eachTick(judge, playSecondCall(h, play, spawns, rescues));
  // a late wave's next call needs a restock
  yield* killLateHealers(h);
}

/**
 * The healer's half of W7 X, with the code 2(27) 6 6 1 // 0 0 0 1 1-3 9 11. Double overstocks at the start and fully
 * restocks the second call's food, which leaves food over for the 42s.
 */
export default healerScript({
  id: "w7-x-healer",
  name: "W7 X healer",
  role: "healer",
  waves: [7],
  codes: [{ text: "W7 2x (42 48 54)\n2(27) 6 6 1\n5x restock\n0 0 0 1 1-3 9 11", end: 66.0 }],
  *run(h) {
    h.keepCalling();
    yield* h.send(h.clicks.walk(HEALER_DISPENSER));
    yield* doubleOverstock(h);
    yield* h.send(h.clicks.walk(RUN_UP));
    yield* h.waitUntilTime(7.8);
    yield* h.send(h.clicks.walk(TOWARD_THE_SIX));
    const play: CodePlay = {
      foods: new Map(),
      end: Math.round(END / TICK),
      tracker: poisonTracker(),
      hold: () => holdSpot(h, play),
    };
    const count = () => play.tracker.update(h.game.tick, h.game.healers);
    yield* eachTick(count, playWave(h, play));
    yield* waitOffRunnerPaths(h, () => h.game.runnersLeft === 0);
  },
});
