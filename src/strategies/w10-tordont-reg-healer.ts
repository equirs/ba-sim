import {
  chebyshev,
  healerScript,
  sameTile,
  tile,
  type HealerApi,
  type HealerView,
  type PoisonFood,
  type ScriptSteps,
} from "ba-sim";
import {
  approach,
  checksOff,
  deathAfter,
  deathTick,
  feedUpTo,
  feedWithOneClick,
  foodsEaten,
  foodsToDieIn,
  healersOut,
  killLeftovers,
  lastFreshSpawnClick,
  leaveForFreshSpawn,
  planReserves,
  poisonEstimate,
  destroyVial,
  restockCalledFood,
  restockNextCallFoods,
  lateReserveCalls,
  spawnTicks,
  waitOffRunnerPaths,
  type Deadline,
  type DeathWindow,
  type ReserveGoal,
} from "ba-sim/strats";
import { HEALER_SPAWN, WEST_LAUNCHER } from "ba-sim/tiles";

const AT_DISPENSER = tile(35, 15);
const BY_THE_TRAP = tile(44, 38);
const NEAR_SPAWN = tile(39, 46);
// beside the healer spawn, for the 42s's and 48s's first foods
const AT_SPAWN = tile(37, 46);
// on the way from the spawn to the dispenser, clear of the stack in the loop
const WEST_OF_THE_LOOP = tile(34, 40);
const NORTH_OF_THE_CANNON = tile(22, 28);
// beside the 48s's spot on (23, 31) by the main on the ramp, off its way in from the east
const BY_THE_CANNON = tile(24, 30);
const TICK = 0.6;
const RESTOCKED = 14;
const KEPT_FOR_RESTOCK = 4;

const SIX = 1;
const TWELVE = 2;
const EIGHTEEN = 3;
const TWENTY_FOUR = 4;
const FORTY_TWO = 5;
const FORTY_EIGHT = 6;
const SIXTY = 7;
const FORTY_TWO_FOODS = 5;
// the latest reserve spawn the healer player waits for before running to the dispenser
const LEAVE_FOR_RESTOCK = 48.0;
// the latest a reserve that comes after the 42s's time takes the food left in the second call
const LATE_RESERVE_FOODS_BY = 52.8;
// the second call's foods for the reserves that spawn in it, the 42s and 48s when they come on time
const RESERVE_FOODS = [FORTY_TWO_FOODS, 1];

// A reserve comes on the first check after a death, one a check, so the 48s needs a death in this window
const FORTY_EIGHT_WINDOW: DeathWindow = { after: 60, by: 80 };
// The 12s's last first call food brings out the 42s, and the 6s's and 18s's foods at 33.0 the 48s and 60s. Any other
// healer of the four can stand in for one of them.
const RESERVE_GOAL: ReserveGoal = {
  cap: 4,
  spawnOn: { [FORTY_TWO]: 70, [FORTY_EIGHT]: 80, [SIXTY]: 100 },
  code: { [SIX]: 1, [TWELVE]: 0, [EIGHTEEN]: 1, [TWENTY_FOUR]: 0 },
};

// the last click that lands the 42s's first food in its window, with a spare tick
const LAST_FORTY_TWO_CLICK = lastFreshSpawnClick(42.0) - TICK;

// plans the reserves' foods so the healer player is back at the spawn for the 42s, or ignoring reach
function reservePlan(h: HealerApi, reach = true) {
  const ticks = Math.floor((LAST_FORTY_TWO_CLICK - h.time + TICK / 2) / TICK);
  return reach ? planReserves(h, RESERVE_GOAL, ticks, HEALER_SPAWN) : planReserves(h, RESERVE_GOAL, Infinity);
}

// whether a healer out of reach might come back in time for a better plan
function worthWaiting(h: HealerApi): boolean {
  const plan = reservePlan(h);
  return [...plan.foods.values()].every((foods) => foods === 0) && reservePlan(h, false).checksOff < plan.checksOff;
}

/**
 * Feeds the healers whose deaths bring out the 42s, 48s and 60s on time, by the code the 6s and 18s. A healer that
 * wanders off can come back, or another of the four takes more food instead.
 */
function* bringOutReserves(h: HealerApi, deadline: Deadline): ScriptSteps {
  let feeding: number | undefined;
  while (!deadlinePassed(h, deadline)) {
    const plan = reservePlan(h);
    const needed = [...plan.foods]
      .filter(([, foods]) => foods > 0)
      .map(([id]) => id)
      .sort((a, b) => distanceTo(h, a) - distanceTo(h, b));
    if (needed.length === 0) {
      if (!worthWaiting(h)) {
        return;
      }
      yield* waitOffRunnerPaths(h, () => !worthWaiting(h) || deadlinePassed(h, deadline));
      continue;
    }
    // sticks with one healer, since switching wastes the walks between them
    feeding = needed.find((id) => id === feeding) ?? needed[0]!;
    // clicking each tick closes on a healer that walks off
    yield* feedUpTo(h, feeding, 1, deadline);
  }
}

// the 24s's code food, unless it would push a reserve's spawn off by keeping the 24s alive
function* feedTwentyFour(h: HealerApi, deadline: Deadline): ScriptSteps {
  const foods = 2 - foodsEaten(h, TWENTY_FOUR);
  const fed = new Map([[TWENTY_FOUR, foods]]);
  if (foods > 0 && checksOff(h, RESERVE_GOAL, fed) <= checksOff(h, RESERVE_GOAL, new Map())) {
    yield* feed(h, TWENTY_FOUR, foods, deadline);
  }
}

// Returns when the healer spawned, or will spawn if no healer eats more, from health bars.
function spawnTime(h: HealerApi, healerId: number): number {
  const out = healersOut(h);
  if (healerId <= out) {
    return (h.game.healers.find(({ id }) => id === healerId)?.spawnedOn ?? -Infinity) * TICK;
  }
  const living = h.game.healers.filter(({ dying }) => !dying);
  const spawns = spawnTicks(
    h.game,
    living.map((healer) => deathAfter(healer, 0, h.game.tick)),
    RESERVE_GOAL.cap,
  );
  return (spawns[healerId - out - 1] ?? Infinity) * TICK;
}

function spawnsBeforeRestock(h: HealerApi, healerId: number): boolean {
  return spawnTime(h, healerId) <= LEAVE_FOR_RESTOCK + TICK / 2;
}

/**
 * Feeds the reserves that spawn by 48.0, by the code 5 foods on the 42s and 1 on the 48s. Food for a second reserve due
 * by then is kept. A first reserve that comes with none due after it takes up to 5 of the food left.
 */
function* feedReserves(h: HealerApi): ScriptSteps {
  const call = yield* h.hearCall();
  for (const [i, planned] of RESERVE_FOODS.entries()) {
    const id = FORTY_TWO + i;
    const following = RESERVE_FOODS[i + 1];
    const nextDue = () => following !== undefined && spawnsBeforeRestock(h, id + 1);
    const deadline = () => {
      if (nextDue()) {
        return leaveForFreshSpawn(h, id + 1, spawnTime(h, id + 1));
      }
      return i === 0 ? LATE_RESERVE_FOODS_BY : lastFreshSpawnClick(spawnTime(h, id));
    };
    if (!spawnsBeforeRestock(h, id) || h.me.count(call) === 0) {
      return;
    }
    if (healersOut(h) < id) {
      yield* h.walkTo(AT_SPAWN);
    }
    yield* waitOffRunnerPaths(
      h,
      () => healersOut(h) >= id || !spawnsBeforeRestock(h, id) || deadlinePassed(h, deadline),
    );
    const kept = nextDue() ? following! : 0;
    yield* feedWithOneClick(h, id, Math.min(planned, h.me.count(call) - kept), deadline);
  }
}

function deadlineTime(deadline: Deadline): number {
  return typeof deadline === "number" ? deadline : deadline();
}

function distanceTo(h: HealerApi, healerId: number): number {
  const healer = h.game.healers.find(({ id, dying }) => id === healerId && !dying);
  return healer === undefined ? Infinity : chebyshev(healer.position, h.me.position);
}

// whether the deadline passes within the ticks
function deadlinePassed(h: HealerApi, deadline: Deadline, ticks = 0): boolean {
  return h.time + ticks * TICK >= deadlineTime(deadline) - TICK / 2;
}

// feeds like feedWithOneClick, pacing until the healer spawns
function* feed(h: HealerApi, healerId: number, foods: number, deadline: Deadline): ScriptSteps {
  yield* waitOffRunnerPaths(h, () => healersOut(h) >= healerId || deadlinePassed(h, deadline));
  yield* feedWithOneClick(h, healerId, foods, deadline);
}

// paces so the next food lands at or after the time, as a code's (t) asks
function* landAtOrAfter(h: HealerApi, seconds: number): ScriptSteps {
  yield* waitOffRunnerPaths(h, () => h.time >= seconds - TICK - TICK / 2);
}

// 2 - 5(27) - 1 - 1
function* feedFirstCall(h: HealerApi): ScriptSteps {
  yield* h.waitUntilTime(7.8);
  yield* h.send(h.clicks.walk(NEAR_SPAWN));
  yield* feed(h, SIX, 1, () => leaveForFreshSpawn(h, TWELVE, 12.0));
  yield* feed(h, TWELVE, 4, () => leaveForFreshSpawn(h, EIGHTEEN, 18.0));
  yield* feed(h, EIGHTEEN, 1, lastFreshSpawnClick(18.0));
  yield* feed(h, SIX, 2 - foodsEaten(h, SIX), () => leaveForFreshSpawn(h, TWENTY_FOUR, 24.0));
  yield* feed(h, TWENTY_FOUR, 1, lastFreshSpawnClick(24.0));
  yield* landAtOrAfter(h, 27.0);
  yield* feed(h, TWELVE, 5 - foodsEaten(h, TWELVE), 30.0);
  yield* moveRpOffWanderingSix(h);
}

// a healer this far from the healer player with no player to follow has wandered off
const WANDERED_RANGE = 10;

function wanderedOff(h: HealerApi, healerId: number): boolean {
  const healer = h.game.healers.find(({ id, dying }) => id === healerId && !dying);
  return (
    healer !== undefined &&
    healer.target?.kind !== "player" &&
    chebyshev(healer.position, h.me.position) > WANDERED_RANGE
  );
}

/**
 * A 6s that wanders off may not be back for its rp at 33.0, whose death by 48.0 brings out the 48s. So its food goes on
 * the 18s or 24s now instead, whichever needs fewer foods to die in the 48s's window.
 */
function* moveRpOffWanderingSix(h: HealerApi): ScriptSteps {
  if (!wanderedOff(h, SIX)) {
    return;
  }
  const foodsFor = (id: number) => {
    const healer = h.game.healers.find((candidate) => candidate.id === id && !candidate.dying);
    return healer === undefined ? null : foodsToDieIn(healer, FORTY_EIGHT_WINDOW, h.game.tick);
  };
  const [target] = [EIGHTEEN, TWENTY_FOUR]
    .filter((id) => foodsFor(id) !== null)
    .sort((a, b) => foodsFor(a)! - foodsFor(b)! || distanceTo(h, a) - distanceTo(h, b));
  if (target !== undefined) {
    h.note("moved the 6s's rp");
    yield* feed(h, target, 1, 30.0);
  }
}

// 1(33) - 0 - 1(33) - 1 - 5 - 1, with the 42s's and 48s's first foods in their windows
function* feedSecondCall(h: HealerApi): ScriptSteps<PoisonFood> {
  const call = yield* h.hearCall();
  yield* approach(h, TWENTY_FOUR, () => h.heard !== call);
  yield* waitOffRunnerPaths(h, () => h.heard !== call);
  const secondCall = yield* h.hearCall();
  const leaveForFortyTwo = () => leaveForFreshSpawn(h, FORTY_TWO, 42.0);
  // the 24s's food isn't timed, so it fills the wait for 33.0
  yield* feed(h, TWENTY_FOUR, 1, 33.0 - TICK);
  yield* landAtOrAfter(h, 33.0);
  yield* bringOutReserves(h, leaveForFortyTwo);
  yield* feedTwentyFour(h, leaveForFortyTwo);
  // A reserve that comes after 48.0, e.g. a 48s at 54.0, gets its food in the last call. Waiting for it would make the
  // restock late, and leaves the healer player in sight of the 60s's spawn.
  yield* feedReserves(h);
  // a heads up for reserves coming later than the code's (user)
  lateReserveCalls(RESERVE_GOAL, (id) => Math.round(spawnTime(h, id) / TICK)).forEach((call) => h.chat(call));
  return secondCall;
}

/**
 * Restocks 14 of each food the last call can be. A healer player who reaches the dispenser after the last call came only
 * keeps that call's food, and fills up on it.
 */
function* restock(h: HealerApi, secondCall: PoisonFood): ScriptSteps {
  if (h.me.position.y >= WEST_OF_THE_LOOP.y) {
    yield* h.walkTo(WEST_OF_THE_LOOP);
  }
  yield* h.send(h.clicks.walk(AT_DISPENSER));
  if (h.heard !== secondCall) {
    yield* h.walkTo(AT_DISPENSER);
    yield* restockCalledFood(h, RESTOCKED);
  } else {
    // with the horn alched, the vial's slot is the last one 14 of each food needs
    yield* destroyVial(h);
    yield* restockNextCallFoods(h, RESTOCKED, KEPT_FOR_RESTOCK);
  }
}

// the red eggs the shooters dupe during the stall, as damage a tick on the healer nearest the cannon
const EGG_DAMAGE_PER_TICK = 1.5;

// how close a healer must be to feed it without chasing
const IN_REACH = 2;
const BY_THE_LAUNCHER = 5;
// 78.0, the wave end the strat aims for
const WAVE_END_GOAL = 130;

// Returns when poison, and eggs during the stall on the healer nearest the cannon, kill each healer, from health bars.
function deathTicks(h: HealerApi, living: readonly HealerView[]): Map<HealerView, number> {
  const [nearest] = [...living].sort(
    (a, b) => chebyshev(a.position, WEST_LAUNCHER) - chebyshev(b.position, WEST_LAUNCHER),
  );
  const stallEnd = h.game.stallEndsOn ?? 0;
  return new Map(
    living.map((healer) => [
      healer,
      deathTick(poisonEstimate(healer), h.game.tick, (tick) =>
        healer === nearest && tick < stallEnd ? EGG_DAMAGE_PER_TICK : 0,
      ),
    ]),
  );
}

// a healer this close to the cannon that follows a player is on its way, and one farther may be stuck or wandering
const COMING_RANGE = 10;

function comingToTheCannon({ position, target }: HealerView): boolean {
  return target?.kind === "player" && chebyshev(position, WEST_LAUNCHER) <= COMING_RANGE;
}

// A healer that sprays the healer player loses its target and wanders, so one that won't die by 78.0 gets a food as it
// comes up to spray.
function aboutToSpray(h: HealerApi, living: readonly HealerView[], deaths: ReadonlyMap<HealerView, number>) {
  return living
    .filter(
      ({ target, position }) =>
        target?.kind === "player" &&
        sameTile(target.position, h.me.position) &&
        chebyshev(position, h.me.position) <= IN_REACH,
    )
    .find((healer) => deaths.get(healer)! > WAVE_END_GOAL);
}

/**
 * Returns the healer to feed next. A healer about to spray the healer player comes first. Then the healer that poison
 * and eggs kill last, if it is in reach or isn't coming to the cannon, else whoever in reach dies last. With none in
 * reach, the healer player goes after the one that dies last, rather than wait for it.
 */
function nextToFeed(h: HealerApi): HealerView | undefined {
  const living = h.game.healers.filter(({ dying }) => !dying);
  const deaths = deathTicks(h, living);
  const sprayer = aboutToSpray(h, living, deaths);
  if (sprayer !== undefined) {
    return sprayer;
  }
  const lastFirst = (healers: readonly HealerView[]) => [...healers].sort((a, b) => deaths.get(b)! - deaths.get(a)!);
  // a healer by the cannon is a short walk, though one that follows another player may stop a few tiles off
  const inReach = (healer: HealerView) =>
    chebyshev(healer.position, h.me.position) <= IN_REACH ||
    chebyshev(healer.position, WEST_LAUNCHER) <= BY_THE_LAUNCHER;
  const [last] = lastFirst(living);
  if (last !== undefined && (inReach(last) || !comingToTheCannon(last))) {
    return last;
  }
  return lastFirst(living.filter(inReach))[0] ?? last;
}

/**
 * The last call, 0/1 - 3 - 7 when every healer reaches the cannon. Each food goes to the healer that would die last, so
 * a healer that wanders off from the cannon's eggs gets more, and a 42s that poison finishes in time gets none.
 */
function* feedThirdCall(h: HealerApi): ScriptSteps {
  yield* h.send(h.clicks.walk(NORTH_OF_THE_CANNON));
  yield* h.walkTo(BY_THE_CANNON);
  yield* h.waitUntilTime(60.6);
  const outOfFood = () => h.heard !== null && h.me.count(h.heard) === 0;
  const done = () => outOfFood() || h.game.healers.every(({ dying }) => dying);
  while (!done()) {
    const target = nextToFeed(h);
    yield* target === undefined ? h.wait() : feedWithOneClick(h, target.id, 1, Infinity);
  }
}

/**
 * The healer's half of Tordont reg 10, with the code 2 - 5(27) - 1 - 1 // 1(33) - 0 - 1(33) - 1 - 5 - 1 // 0/1 - 3 - 7.
 * It alchs the horn before stocking, which leaves room for 14 of the last call's food after the restock.
 */
export default healerScript({
  id: "w10-tordont-reg-healer",
  name: "Tordont reg healer",
  role: "healer",
  waves: [10],
  *run(h) {
    h.keepCalling();
    yield* h.send(h.clicks.walk(AT_DISPENSER));
    yield* h.alchHorn();
    yield* h.waitUntilTime(1.2);
    yield* h.stockPoison();
    yield* h.send(h.clicks.walk(BY_THE_TRAP));
    yield* feedFirstCall(h);
    const secondCall = yield* feedSecondCall(h);
    yield* restock(h, secondCall);
    yield* feedThirdCall(h);
    yield* killLeftovers(h);
  },
});
