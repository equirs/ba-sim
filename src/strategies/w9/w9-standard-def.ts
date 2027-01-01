import { defenderScript, tile, type DefenderApi, type Food, type RunnerView, type ScriptSteps } from "ba-sim";
import { chebyshev, sameTile, TICK, waveTick, stopWhen, typedTime } from "ba-sim/utils/basics";
import { shootCapesAndStrayRunner, EAST_SIDE_CANNON, shootLeftovers } from "ba-sim/utils/cannon";
import {
  blockWestCrash,
  distractionTile,
  dropAllBut,
  eastStartToMainstack,
  holdTheTrap,
  killLeftoverRunners,
  multikillAlignedRunners,
  strandedRunners,
  waitForSoftStepOff,
} from "ba-sim/utils/defender";
import { phaseWatch } from "ba-sim/utils/movement";
import { lastHealerOut } from "ba-sim/utils/penance";
import { follows } from "ba-sim/presets";
import {
  DELAY_POST_MAINSTACK,
  EAST_LOGS,
  EAST_OF_CANNON,
  EAST_TRAP,
  NORTH_EAST_OF_TRAP,
  NORTH_OF_TRAP,
  NORTH_WEST_OF_TRAP,
  SOUTH_OF_TRAP,
  WEST_LOGS,
} from "ba-sim/tiles";
import { FOODS } from "ba-sim/mechanics";

const TO_LOGS = 18.6;
// how long to wait for the 18s to spray you
const SPRAY_WAIT = 5;
// runners that die before you stand on trap food
const FIRST_DEATHS = 2;
// good food to save for the last drop, after the 48s runner's first move
const KEPT_FOOD = 4;
const LEFTOVERS_FROM = 87.0;

/**
 * Stock after calling. Drop safety food, trap food, bad trail and ms, get 2 logs, wait by trap until 2 runners die.
 * Stand on trap food, drop all but 4 of the second call, repair.
 * At 39.0, let one runner die while distraction food holds the rest, then stand on trap food again. Bad food and the
 * last 4 for the 48s runner. If you start late, the last food goes down nw of trap instead, and you stand there. Multi
 * on the call change, repair.
 * Lure the 30s, 36s and 48s east of the cannon, or go straight to the cannon if there's a 60s. Shoot reds during main's
 * cape.
 */
export default defenderScript({
  id: "w9-standard-def",
  name: "Standard def",
  role: "defender",
  waves: [9],
  formats: ["DuoAtt"],
  *run(d) {
    d.keepCalling();
    yield* eastStartToMainstack(d);
    yield* d.waitUntilTime(TO_LOGS);
    if (sameTile(d.me.position, DELAY_POST_MAINSTACK)) {
      yield* d.waitUntil(() => !eighteenStaysOn(d), SPRAY_WAIT);
    }
    yield* d.take(EAST_LOGS, "logs");
    yield* d.take(WEST_LOGS, "logs");
    // going around takes too long, you'd miss the block
    if (!(yield* aroundFollowers(d))) {
      yield* blockWestCrash(d, { spareThird: true });
    }
    yield* multikillAlignedRunners(d);
    yield* holdTheTrap(d, FIRST_DEATHS, KEPT_FOOD);
    if (!(yield* killOneRunner(d))) {
      yield* dropTrapFood(d);
    }
    yield* stepOffForMultikill(d);
    if (lastHealerOut(d)) {
      // if the 8th came at 60.0, it follows you to the east side of the cannon and holds still for the spam
      d.note("took the 60s to the cannon");
      yield* d.walkTo(EAST_OF_CANNON);
    } else {
      yield* relureFromSouth(d);
    }
    const stranded = () => strandedRunners(d, LEFTOVERS_FROM);
    yield* stopWhen(stranded, shootCapesAndStrayRunner(d));
    // shots stop once healers are dead, but runners may be left
    yield* d.waitUntil(() => d.game.runnersLeft === 0 || stranded(), Infinity);
    if (d.game.runnersLeft > 0) {
      d.note("fed leftover runners");
      yield* killLeftoverRunners(d);
    }
    yield* shootLeftovers(d, EAST_SIDE_CANNON);
  },
});

const EIGHTEEN = 3;

// whether the 18s is on you and won't spray next tick, so it would follow you to logs
function eighteenStaysOn(d: DefenderApi): boolean {
  const eighteen = d.game.healer(EIGHTEEN);
  if (eighteen === undefined || eighteen.dying || !follows(d, eighteen)) {
    return false;
  }
  // healers can't spray diagonally
  const { x, y } = eighteen.nextPosition;
  return Math.abs(x - d.me.position.x) + Math.abs(y - d.me.position.y) !== 1;
}

// 12s and 18s foods by the end of the second call
const CODE_FOODS = [
  [2, 8],
  [EIGHTEEN, 2],
] as const;
// way back from west logs around the healers behind you, then straight east to trap
const AROUND_FOLLOWERS = [tile(26, 45), tile(31, 37)];

// If a 12s or 18s that still needs food followed you to logs, go around it. It'll spray you by trap instead, where it
// can bounce off runners. If it sprays out west, it wanders off.
function* aroundFollowers(d: DefenderApi): ScriptSteps<boolean> {
  const unfed = CODE_FOODS.some(([id, foods]) => {
    const healer = d.game.healer(id);
    return healer !== undefined && !healer.dying && healer.foodsEaten < foods && follows(d, healer);
  });
  if (!unfed) {
    return false;
  }
  d.note("led healers around from the logs");
  for (const at of AROUND_FOLLOWERS) {
    yield* d.startWalking(at);
    yield* d.waitUntil(() => d.ticksToArrive() === 0);
  }
  return true;
}

// step off to let one runner eat while the rest take distraction food, and when to take that back
const ONE_KILL_FROM = 39.0;
const DISTRACTION_BACK = 45.0;
// if you start late (e.g. after a repair), leave distraction food down this long, same as the late one
const DISTRACTION_HOLD = DISTRACTION_BACK - ONE_KILL_FROM;
// runners this close to trap food crashed next to it, so distraction food pulls all but one
const CRASHED_NEAR = 2;
// drop distraction food later if a stack of runners is coming
const LATE_DISTRACTION = 45.0;
// if you step off later, runners lose the distraction food after 52.8. they'd only look for trap food again on 61.8,
// too late for the multi
const LATEST_DISTRACTION_STEP_OFF = 44.4;

/**
 * Step off at 39.0 and drop distraction food so only one runner dies and the trap keeps a charge. Take it back at 45.0,
 * or 6.0 after a late drop, then stand on trap food again. Go back sooner if another runner comes for trap food after
 * that one. If it's too late for distraction food, stand nw of trap on the last food instead.
 * Returns whether the last food is down.
 */
function* killOneRunner(d: DefenderApi): ScriptSteps<boolean> {
  yield* d.waitUntilTime(ONE_KILL_FROM);
  const late = d.time > ONE_KILL_FROM + TICK / 2;
  if (d.game.runners.some(({ dying, position }) => !dying && chebyshev(position, NORTH_OF_TRAP) <= CRASHED_NEAR)) {
    yield* waitForSoftStepOff(d);
    if (d.time > LATEST_DISTRACTION_STEP_OFF + TICK / 2) {
      yield* standNorthWest(d);
      return true;
    }
    yield* distract(d, (dropped) => (late ? dropped + DISTRACTION_HOLD : DISTRACTION_BACK));
    return false;
  }
  // if there's no runner by trap, distraction food would pull them all
  if (yield* letOneRunnerEat(d)) {
    d.note("let one runner onto the trap food");
    return false;
  }
  d.note("blocked a stack, distraction food later");
  const deaths = d.game.runnersKilled;
  yield* d.waitUntilTime(LATE_DISTRACTION);
  if (d.game.runnersKilled === deaths && !d.game.runners.some(({ dying }) => dying)) {
    yield* distract(d, () => LATE_DISTRACTION + DISTRACTION_HOLD);
  }
  return false;
}

// Step nw of trap so one runner dies on trap food, and drop the last food under you with bad food at the bottom. The
// rest stack up around you for the multi.
function* standNorthWest(d: DefenderApi): ScriptSteps {
  d.note("stood north-west of the trap on the last food");
  yield* d.walkTo(NORTH_WEST_OF_TRAP);
  const call = yield* d.hearCall();
  const badFood = heldBadFood(d);
  yield* d.send(...d.clicks.drop(1, badFood), ...d.clicks.drop(d.me.count(call), call));
  // the rest need this food before the 48s runner moves, so take the bad food back if it goes w
  const last = yield* lastRunnerOut(d);
  if (last !== undefined && (yield* d.firstMovementOf(last.id)) === "west") {
    d.note("took back the bad food for a west runner");
    yield* d.take(NORTH_WEST_OF_TRAP, badFood);
  }
}

// drop distraction food so one runner dies on trap food, then take it back at the time `backFrom` gives for when you
// dropped it
function* distract(d: DefenderApi, backFrom: (dropped: number) => number): ScriptSteps {
  // a runner already on the tile would eat the food
  const at = distractionTile(d);
  yield* d.startWalking(at);
  const lure = heldBadFood(d);
  yield* d.dropOnArrival(1, null, lure);
  const back = backFrom(d.time);
  const dyingAtTrap = () =>
    d.game.runners.some(({ dying, position }) => dying && chebyshev(position, NORTH_OF_TRAP) <= 1);
  // a runner already on trap food goes for distraction food once the kill clears
  const coming = () =>
    d.game.runners.some(
      ({ dying, position, target }) =>
        !dying && !sameTile(position, NORTH_OF_TRAP) && target !== null && sameTile(target.tile, NORTH_OF_TRAP),
    );
  // runner still shows the eaten food as its target on the kill tick
  let killedOn: number | null = null;
  yield* d.waitUntil(() => {
    killedOn ??= dyingAtTrap() ? d.game.tick : null;
    return d.time >= back - TICK / 2 || (killedOn !== null && d.game.tick > killedOn && coming());
  }, Infinity);
  if (d.time < back - TICK / 2) {
    // taking the food would cost the tick you need to get there first
    d.note("went back to the trap food early");
  } else if (d.game.groundAt(at).some(({ kind }) => kind === lure)) {
    // runners lose the distraction food and crash by trap food instead
    yield* d.take(at, lure);
  }
  yield* backOntoTrapFood(d);
}

// any food you have other than the call, stock doesn't always give you both
function heldBadFood(d: DefenderApi): Food {
  return FOODS.find((food) => food !== d.heard && d.me.count(food) > 0) ?? d.badFood;
}

// if you got phased, step beside trap food and back, unless a runner this close could take it
const UNPHASE_CLEARANCE = 2;

// walk back onto trap food, and unphase if a teammate ran through you on the way
function* backOntoTrapFood(d: DefenderApi): ScriptSteps {
  const phased = phaseWatch(d);
  let isPhased = false;
  yield* d.startWalking(NORTH_OF_TRAP);
  yield* d.waitUntil(() => {
    isPhased = phased();
    return sameTile(d.me.position, NORTH_OF_TRAP);
  }, Infinity);
  const near = d.game.runners.some(
    ({ dying, position }) => !dying && chebyshev(position, NORTH_OF_TRAP) <= UNPHASE_CLEARANCE,
  );
  if (isPhased && !near) {
    d.note("stepped off the trap food and back after a phase");
    yield* d.walkTo(NORTH_EAST_OF_TRAP);
    yield* d.walkTo(NORTH_OF_TRAP);
  }
}

// how far out to block a stack, since stepping back on takes a tick
const STACK_BLOCK = 2;

/**
 * Step off trap food and back on as the first runner gets within a tile. Runners move before you, so you land behind it
 * and block the rest. If a stack comes together, block a tile further out so none of them eat.
 * Returns false (back on the food) if it's a stack, or none came by the late distraction.
 */
function* letOneRunnerEat(d: DefenderApi): ScriptSteps<boolean> {
  yield* d.walkTo(NORTH_EAST_OF_TRAP);
  const distances = () =>
    d.game.runners
      .filter(({ dying, target }) => !dying && target !== null && sameTile(target.tile, NORTH_OF_TRAP))
      .map(({ position }) => chebyshev(position, NORTH_OF_TRAP));
  const lead = () => Math.min(...distances());
  const stacked = () => lead() <= STACK_BLOCK && distances().filter((at) => at === lead()).length > 1;
  yield* d.waitUntil(() => lead() <= 1 || stacked() || d.time >= LATE_DISTRACTION - TICK, Infinity);
  const alone = !stacked() && lead() <= 1;
  yield* d.walkTo(NORTH_OF_TRAP);
  return alone;
}

const TRAP_DROP = 48.0;

/**
 * At 48.0, drop all but 4 of the call on trap food. Drop the last 4 once the 48s runner moves, with bad food under them
 * unless it's w. Whoever eats the bad food can relure healers.
 */
function* dropTrapFood(d: DefenderApi): ScriptSteps {
  yield* d.waitUntilTime(TRAP_DROP);
  const call = yield* d.hearCall();
  yield* dropAllBut(d, KEPT_FOOD);
  const last = yield* lastRunnerOut(d);
  const move = last === undefined ? null : yield* d.firstMovementOf(last.id);
  const badFood = move !== null && move !== "west" ? d.clicks.drop(1, heldBadFood(d)) : [];
  yield* d.send(...badFood, ...d.clicks.drop(KEPT_FOOD, call));
}

// how long to wait for the 48.0 runner
const SPAWN_WAIT = 3;

// last runner spawns here, put bad food under the last drop unless it goes w first
const LAST_RUNNER_SPAWN = 48.0;

// wait for the 48.0 runner, if there is one
function* lastRunnerOut(d: DefenderApi): ScriptSteps<RunnerView | undefined> {
  const spawn = waveTick(LAST_RUNNER_SPAWN);
  const spawned = () => d.game.runners.find(({ spawnedOn }) => spawnedOn >= spawn);
  yield* d.waitUntil(() => spawned() !== undefined || d.game.tick > spawn + SPAWN_WAIT, Infinity);
  return spawned();
}

const STEP_OFF = 60.0;

/**
 * Stand on trap food until the call change, step south of trap before calling, then repair. Waiting runners all eat
 * together.
 */
function* stepOffForMultikill(d: DefenderApi): ScriptSteps {
  yield* d.waitUntilTime(STEP_OFF - TICK);
  d.holdCalls();
  yield* d.waitUntilTime(STEP_OFF);
  yield* d.startWalking(SOUTH_OF_TRAP);
  d.keepCalling();
  yield* d.waitUntilOn(SOUTH_OF_TRAP);
  callEarlyEighth(d);
  if (d.game.traps.east.needsRepair) {
    yield* d.repair("east");
  }
}

// when the 8th usually spawns
const USUAL_EIGHTH = 66.0;

// call it if the 8th is out before 66.0, e.g. "60sp", healer can't see it from the dispenser
function callEarlyEighth(d: DefenderApi): void {
  const eighth = d.game.healer(d.game.healersTotal);
  if (eighth !== undefined && eighth.spawnedOn < waveTick(USUAL_EIGHTH)) {
    d.chat(`${typedTime(eighth.spawnedOn)}sp`);
  }
}

// south of trap, out of the 66s's los. healers bounce off the blughhhed runner onto you here
const RELURE_SPOT = tile(EAST_TRAP.x, 29);
// 30s, 36s and 48s, need these east of the cannon for reds and healer's spam
const IMPORTANT = [5, 6, 7];
// a healer this close will trail you into the pocket or onto the east side of the cannon
const TRAILING = 3;
const TO_LAUNCHER_BY = 69.6;

/**
 * Wait on y=29 south of trap for the 30s, 36s and 48s to bounce off the blughhhed runner onto you. Leave once they're
 * all following closely, or in time for main's cape, so they trail you to the launcher.
 */
function* relureFromSouth(d: DefenderApi): ScriptSteps {
  yield* d.walkTo(RELURE_SPOT);
  const trailing = () =>
    d.game.healers
      .filter(({ id, dying }) => IMPORTANT.includes(id) && !dying)
      .every((healer) => follows(d, healer) && chebyshev(healer.position, d.me.position) <= TRAILING);
  yield* d.waitUntil(() => d.time >= TO_LAUNCHER_BY - TICK / 2 || trailing(), Infinity);
  d.note(trailing() ? "relured the 30s, 36s and 48s" : "left the relure spot");
}
