import { defenderScript, tile, type DefenderApi, type Food, type RunnerView, type ScriptSteps } from "ba-sim";
import { chebyshev, sameTile, TICK, waveTick, stopWhen, typedTime } from "ba-sim/utils/basics";
import { shootCapesAndStrayRunner, EAST_SIDE_CANNON, shootLeftovers } from "ba-sim/utils/cannon";
import {
  blockWestCrash,
  dropAllBut,
  dropMainstack,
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
  DISTRACTION_FOOD,
  EAST_LOGS,
  EAST_TRAP,
  NORTH_OF_TRAP,
  SHIR_MAINSTACK,
  TRAIL,
  WEST_LOGS,
} from "ba-sim/tiles";

const TOWARD_DISPENSER = tile(33, 16);
// bad food south of the trap, then the cubby out of the 6s's sight
const SAFETY_FOOD = tile(43, 29);
const CUBBY = tile(42, 31);
const TO_TRAP = 12.0;
const TRAP_FOOD = 4;
const TO_LOGS = 18.6;
const EIGHTEEN = 3;
// the 12s's and 18s's foods by the end of the second call
const CODE_FOODS = [
  [2, 8],
  [EIGHTEEN, 2],
] as const;
// the most ticks the defender waits for the 18s to spray it
const SPRAY_WAIT = 5;
// the way back from the west logs around the healers behind the defender, then straight east to the trap
const AROUND_FOLLOWERS = [tile(26, 45), tile(31, 37)];
// the runners that die before the defender holds the trap food
const FIRST_DEATHS = 2;
// the step off the trap food that lets one runner eat while the rest take the distraction food, and the take back
const ONE_KILL_FROM = 39.0;
const DISTRACTION_BACK = 45.0;
// a one-kill that starts late, e.g. after a repair, keeps the distraction food down this long, as the late
// distraction's does
const DISTRACTION_HOLD = DISTRACTION_BACK - ONE_KILL_FROM;
// runners this close to the trap food at the one-kill crashed beside it, so the distraction food draws all but one
const CRASHED_NEAR = 2;
// with a stack of runners on their way, the distraction food goes down later
const LATE_DISTRACTION = 45.0;
// where the defender steps off the trap food to let one runner eat, out of the runners' way from the west
const BESIDE_TRAP_FOOD = tile(EAST_TRAP.x + 1, EAST_TRAP.y + 1);
// how far out a stack of runners gets blocked, since the step back on lands a tick later
const STACK_BLOCK = 2;
// a phased defender steps beside the trap food and back unless a runner this close could take it meanwhile
const UNPHASE_CLEARANCE = 2;
const TRAP_DROP = 48.0;
// the good food kept for the last drop after the 48s runner's first move
const KEPT_FOOD = 4;
// the runner spawning then gets bad food under the last drop unless it walks west first
const LAST_RUNNER_SPAWN = 48.0;
// the step south of the trap on the call change, with the call and the repair after it
const STEP_OFF = 60.0;
const SOUTH_OF_TRAP = tile(EAST_TRAP.x, EAST_TRAP.y - 1);
// South of the trap and out of the 66s's sight, where healers bounce off the blughhhed runner onto the defender
const RELURE_SPOT = tile(EAST_TRAP.x, 29);
// the 8th's usual spawn
const USUAL_EIGHTH = 66.0;
// the cannon's east side, on the way to the launcher
const EAST_OF_CANNON = tile(43, 31);
// the 30s, 36s and 48s, which the reds and the healer player's spam east of the cannon need
const IMPORTANT = [5, 6, 7];
// a follower this close trails the defender into the pocket or onto the cannon's east side
const TRAILING = 3;
// the defender leaves for the launcher by then, ahead of the main's cape
const TO_LAUNCHER_BY = 69.6;
const LEFTOVERS_FROM = 87.0;
const FOODS: readonly Food[] = ["crackers", "tofu", "worms"];

/**
 * Wave 9 Standard. Stocks after calling, drops safety food south of the trap, then trap food, bad food on the trail and
 * a mainstack, takes two logs and waits by the trap until 2 runners die. Then holds the trap food, adds all but 4 of the
 * second call's and repairs. At 39.0 it lets one runner die while the rest take distraction food, then holds the trap
 * food again and drops bad food for the 48s runner and the last 4. On the call change it steps south of the trap and
 * repairs for a multikill. Then lures the 30s, 36s and 48s east of the cannon, or goes right to the cannon with a 60s,
 * and shoots reds during the main's cape.
 */
export default defenderScript({
  id: "w9-standard-def",
  name: "Standard def",
  role: "defender",
  waves: [9],
  formats: ["DuoAtt"],
  *run(d) {
    d.keepCalling();
    // an insta's first tick has no call to make, so the defender steps toward the dispenser first
    yield* d.send(d.clicks.walk(TOWARD_DISPENSER));
    yield* d.stock();
    yield* d.send(d.clicks.walk(SAFETY_FOOD));
    yield* d.waitUntilOn(SAFETY_FOOD);
    yield* d.drop(1, d.badFood);
    yield* d.send(d.clicks.walk(CUBBY));
    yield* d.waitUntilTime(TO_TRAP);
    yield* d.startWalking(NORTH_OF_TRAP);
    // a tick on the trap food, as most players take, so a ws s second runner reaches the Henke mainstack with the
    // defender rather than stopping short behind them and crashing the first
    yield* d.dropOnArrival(TRAP_FOOD);
    yield* d.startWalking(SHIR_MAINSTACK);
    yield* d.waitUntilOn(TRAIL);
    yield* d.dropAndWalk(1, SHIR_MAINSTACK, d.badFood);
    yield* dropMainstack(d);
    yield* d.waitUntilTime(TO_LOGS);
    if (sameTile(d.me.position, DELAY_POST_MAINSTACK)) {
      yield* d.waitUntil(() => !eighteenStaysOn(d), SPRAY_WAIT);
    }
    yield* d.take(EAST_LOGS, "logs");
    yield* d.take(WEST_LOGS, "logs");
    // the way around gets the defender back too late for the block
    if (!(yield* aroundFollowers(d))) {
      yield* blockWestCrash(d, { spareThird: true });
    }
    yield* multikillAlignedRunners(d);
    yield* holdTheTrap(d, FIRST_DEATHS, KEPT_FOOD);
    yield* killOneRunner(d);
    yield* dropTrapFood(d);
    yield* stepOffForMultikill(d);
    if (lastHealerOut(d)) {
      // an 8th out on the 60.0 check follows the defender to the cannon's east side, still for the spam
      d.note("took the 60s to the cannon");
      yield* d.walkTo(EAST_OF_CANNON);
    } else {
      yield* relureFromSouth(d);
    }
    const stranded = () => strandedRunners(d, LEFTOVERS_FROM);
    yield* stopWhen(stranded, shootCapesAndStrayRunner(d));
    // the shots end with the healers, which can leave runners
    yield* d.waitUntil(() => d.game.runnersLeft === 0 || stranded(), Infinity);
    if (d.game.runnersLeft > 0) {
      d.note("fed leftover runners");
      yield* killLeftoverRunners(d);
    }
    yield* shootLeftovers(d, EAST_SIDE_CANNON);
  },
});

// whether the 18s follows the defender and doesn't spray it next tick, so it would follow the defender to the logs
function eighteenStaysOn(d: DefenderApi): boolean {
  const eighteen = d.game.healer(EIGHTEEN);
  if (eighteen === undefined || eighteen.dying || !follows(d, eighteen)) {
    return false;
  }
  // a healer sprays from the four sides, not from a corner
  const { x, y } = eighteen.nextPosition;
  return Math.abs(x - d.me.position.x) + Math.abs(y - d.me.position.y) !== 1;
}

// Goes around the 12s or 18s that followed the defender to the logs with foods still to eat, so they spray it by the
// trap, with runners there to bounce off, rather than out west, where they'd wander off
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

/**
 * Steps off the trap food at 39.0 and drops distraction food, so one runner dies at the trap, leaving it a charge, and
 * the rest go for the distraction food. Takes it back at 45.0, or 6.0 after a late drop (e.g. after a repair), and
 * holds the trap food again. It's sooner when another runner comes for the trap food after the one that died.
 */
function* killOneRunner(d: DefenderApi): ScriptSteps {
  yield* d.waitUntilTime(ONE_KILL_FROM);
  const late = d.time > ONE_KILL_FROM + TICK / 2;
  if (d.game.runners.some(({ dying, position }) => !dying && chebyshev(position, NORTH_OF_TRAP) <= CRASHED_NEAR)) {
    yield* waitForSoftStepOff(d);
    yield* distract(d, (dropped) => (late ? dropped + DISTRACTION_HOLD : DISTRACTION_BACK));
    return;
  }
  // with no runner by the trap, the distraction food would draw them all
  if (yield* letOneRunnerEat(d)) {
    d.note("let one runner onto the trap food");
    return;
  }
  d.note("blocked a stack, distraction food later");
  const deaths = d.game.runnersKilled;
  yield* d.waitUntilTime(LATE_DISTRACTION);
  if (d.game.runnersKilled === deaths && !d.game.runners.some(({ dying }) => dying)) {
    yield* distract(d, () => LATE_DISTRACTION + DISTRACTION_HOLD);
  }
}

/**
 * Steps off the trap food and back on as the first runner comes within a tile of it. Runners step before players, so
 * the step lands behind it and blocks the rest. Returns false, back on the food, if a stack comes together or none
 * comes by the late distraction. A stack is blocked a tile further out, so none of it eats.
 */
function* letOneRunnerEat(d: DefenderApi): ScriptSteps<boolean> {
  yield* d.walkTo(BESIDE_TRAP_FOOD);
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

// drops distraction food so one runner dies on the trap food, then takes it back at the time `backFrom` gives for the
// drop's time
function* distract(d: DefenderApi, backFrom: (dropped: number) => number): ScriptSteps {
  yield* d.startWalking(DISTRACTION_FOOD);
  const lure = heldBadFood(d);
  yield* d.dropOnArrival(1, null, lure);
  const back = backFrom(d.time);
  const dyingAtTrap = () =>
    d.game.runners.some(({ dying, position }) => dying && chebyshev(position, NORTH_OF_TRAP) <= 1);
  // a runner already on the trap food goes for the distraction food once the kill clears
  const coming = () =>
    d.game.runners.some(
      ({ dying, position, target }) =>
        !dying && !sameTile(position, NORTH_OF_TRAP) && target !== null && sameTile(target.tile, NORTH_OF_TRAP),
    );
  // a runner whose food the kill ate still shows it as its target on the kill's tick
  let killedOn: number | null = null;
  yield* d.waitUntil(() => {
    killedOn ??= dyingAtTrap() ? d.game.tick : null;
    return d.time >= back - TICK / 2 || (killedOn !== null && d.game.tick > killedOn && coming());
  }, Infinity);
  if (d.time < back - TICK / 2) {
    // a take would cost the tick that gets the defender there first
    d.note("went back to the trap food early");
  } else if (d.game.groundAt(DISTRACTION_FOOD).some(({ kind }) => kind === lure)) {
    // runners going for the distraction food lose it and crash by the trap food instead
    yield* d.take(DISTRACTION_FOOD, lure);
  }
  yield* backOntoTrapFood(d);
}

// Walks back onto the trap food. A teammate running through it on the way phases the defender, so it steps beside it
// and back when no runner could take the food meanwhile.
function* backOntoTrapFood(d: DefenderApi): ScriptSteps {
  const phased = phaseWatch(d);
  let isPhased = false;
  yield* d.send(d.clicks.walk(NORTH_OF_TRAP));
  yield* d.waitUntil(() => {
    isPhased = phased();
    return sameTile(d.me.position, NORTH_OF_TRAP);
  }, Infinity);
  const near = d.game.runners.some(
    ({ dying, position }) => !dying && chebyshev(position, NORTH_OF_TRAP) <= UNPHASE_CLEARANCE,
  );
  if (isPhased && !near) {
    d.note("stepped off the trap food and back after a phase");
    yield* d.walkTo(BESIDE_TRAP_FOOD);
    yield* d.walkTo(NORTH_OF_TRAP);
  }
}

/**
 * Drops any more than 4 of the call on the trap food at 48.0, then the last 4 once the 48s runner moves, with bad food
 * under them unless it walks west first. The runner that eats the bad food can relure healers.
 */
function* dropTrapFood(d: DefenderApi): ScriptSteps {
  yield* d.waitUntilTime(TRAP_DROP);
  const call = yield* d.hearCall();
  yield* dropAllBut(d, KEPT_FOOD);
  const last = yield* lastRunnerOut(d);
  const move = last === undefined ? null : yield* d.firstMovementOf(last.id);
  const badFood = move !== null && move !== "west" ? d.clicks.drop(heldBadFood(d)) : [];
  yield* d.send(...badFood, ...d.clicks.drop(call, Math.min(KEPT_FOOD, d.me.count(call))));
}

// a food other than the call that the defender holds, since the stock-up's mix can lack one of the two
function heldBadFood(d: DefenderApi): Food {
  return FOODS.find((food) => food !== d.heard && d.me.count(food) > 0) ?? d.badFood;
}

// the most ticks the defender waits for the 48.0 spawn check's runner
const SPAWN_WAIT = 3;

// Waits for the runner out on the 48.0 spawn check, if one comes then
function* lastRunnerOut(d: DefenderApi): ScriptSteps<RunnerView | undefined> {
  const spawn = waveTick(LAST_RUNNER_SPAWN);
  const spawned = () => d.game.runners.find(({ spawnedOn }) => spawnedOn >= spawn);
  yield* d.waitUntil(() => spawned() !== undefined || d.game.tick > spawn + SPAWN_WAIT, Infinity);
  return spawned();
}

/**
 * Holds the trap food until the call change, then steps south of the trap before calling, and repairs, so the runners
 * waiting by it eat together.
 */
function* stepOffForMultikill(d: DefenderApi): ScriptSteps {
  yield* d.waitUntilTime(STEP_OFF - TICK);
  d.holdCalls();
  yield* d.waitUntilTime(STEP_OFF);
  yield* d.send(d.clicks.walk(SOUTH_OF_TRAP));
  d.keepCalling();
  yield* d.waitUntilOn(SOUTH_OF_TRAP);
  callEarlyEighth(d);
  if (d.game.traps.east.needsRepair) {
    yield* d.repair("east");
  }
}

// calls an 8th out before the 66.0 check, e.g. "60sp", for the healer player at the dispenser
function callEarlyEighth(d: DefenderApi): void {
  const eighth = d.game.healer(d.game.healersTotal);
  if (eighth !== undefined && eighth.spawnedOn < waveTick(USUAL_EIGHTH)) {
    d.chat(`${typedTime(eighth.spawnedOn)}sp`);
  }
}

/**
 * Waits on y=29 south of the trap for the 30s, 36s and 48s to relure onto the defender, bouncing off the blughhhed
 * runner, rather than going straight to the cannon. Leaves once each living one follows it closely, or ahead of the
 * main's cape, so they trail it toward the launcher.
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
