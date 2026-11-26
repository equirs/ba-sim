import {
  defenderScript,
  sameTile,
  tile,
  type DefenderApi,
  type Food,
  type HealerView,
  type ScriptSteps,
  type Tile,
} from "ba-sim";
import {
  badBlue,
  OPEN_LAUNCHER_AT,
  hideFromHealerSpawn,
  holdsUpHealer,
  holdTheStand,
  shootDuringCapes,
  STOCK_CLICK,
  toTheLauncherStand,
} from "ba-sim/strats";
import {
  EAST_OF_TRAP,
  HENKE_MAINSTACK,
  HENKE_TRAIL,
  WEST_LOGS,
  EAST_LOGS,
  NEXT_TO_TRAP,
  NORTH_OF_TRAP,
  NORTH_WEST_OF_TRAP,
} from "ba-sim/tiles";

const HIDING_TILE = tile(26, 45);
// south of the east cannon platform
const CANNON_PATH = tile(40, 29);
const CANNON_TURN_X = 38;
// out of sight of the 24s healer spawn
const CANNON_HIDING_TILE = tile(42, 31);
const RELURE_TILE = tile(46, 38);
// the lure tiles below the horn of glory platform, west to east. A healer following a player on the platform walks
// down that player's column onto the lure tile in it.
const LURE_TILES = [tile(46, 22), tile(47, 23), tile(48, 24)];
// the platform row the defender lures from
const LURE_ROW = 19;
const RELURE_FOOD = 2;
const FOODS: readonly Food[] = ["crackers", "tofu", "worms"];

/**
 * The Blue wave 9 strat. The defender hides from the 18s and 24s healers, sets up trap food and stall food, and repairs
 * twice before leaving around 49.8 to relure healers, while a collector renders the runners. The last 5 runners eat the
 * stall food, then multikill on the trap food. Fails to kill every runner by 75.0 in about 1 in 700 waves, all when 5
 * or more runners go west.
 */
export default defenderScript({
  id: "w9-blue-def",
  name: "W9 blue def",
  role: "defender",
  waves: [9],
  params: { stockClick: STOCK_CLICK },
  *run(d, { stockClick }) {
    d.keepCalling();
    yield* setUpAndRepair(d, stockClick);
    yield* restockTrapFood(d);
    // the POV's drop click on the north food
    yield* d.waitUntilTime(41.4);
    yield* d.dropOnArrival(1);
    yield* d.waitUntilTime(43.8);
    yield* d.walkTo(NEXT_TO_TRAP);
    yield* repairAgain(d);
    yield* dropLastFood(d);
    if (badBlue(d)) {
      yield* toTheLauncher(d);
      return;
    }
    yield* waitForRps(d);
    yield* staggerLures(d);
  },
});

// past the trap's healers on the way to the launcher, which they may relure onto (recordings)
const TO_LAUNCHER = tile(45, 28);

/**
 * Bad blue: takes the healers lured onto the defender to the east cannon, stands by the launcher with the collector and
 * fires reds during the cape, as in the recordings, then waits there until the runners are dead (user).
 */
function* toTheLauncher(d: DefenderApi): ScriptSteps {
  yield* d.walkTo(TO_LAUNCHER);
  yield* shootFromTheStand(d);
  yield* d.waitUntil(() => d.game.runnersLeft === 0 && d.game.runners.every(({ dying }) => dying), Infinity);
}

function* shootFromTheStand(d: DefenderApi): ScriptSteps {
  yield* toTheLauncherStand(d);
  yield* holdTheStand(d, OPEN_LAUNCHER_AT);
  yield* shootDuringCapes(d);
}

// south of the ramp up to the horn of glory platform (recording), and the tile beside it out of the ramp's column
const RP_WAIT_TILE = tile(46, 26);
const OUT_OF_THE_WAY = tile(45, 26);
// the 30s, 36s and 42s, which the team relures to the platform for the healer player's spam (user)
const RPS = [5, 6, 7];
// how many of a lured healer's steps the defender looks ahead, which leaves a tick to step aside
const HEALER_LOOKAHEAD = 3;

/**
 * Waits south of the ramp until a 30s, 36s or 42s lures onto the defender, for as long as any is alive (user). Earlier
 * healers lured onto it don't count, since their poison mostly kills them on time.
 */
function* waitForRps(d: DefenderApi): ScriptSteps {
  const onMe = ({ dying, zombie, target }: HealerView) =>
    !dying && !zombie && target?.kind === "player" && sameTile(target.position, d.me.position);
  const rpOnMe = () => d.game.healers.some((healer) => RPS.includes(healer.id) && onMe(healer));
  const rpsLeft = () => d.game.healers.some(({ id, dying }) => RPS.includes(id) && !dying);
  while (!rpOnMe() && rpsLeft()) {
    const spot = waitSpot(d);
    const heading = d.me.destination !== null && sameTile(d.me.destination, spot);
    yield* sameTile(d.me.position, spot) || heading ? d.wait() : d.send(d.clicks.walk(spot));
  }
  if (rpOnMe()) {
    d.note("def caught an rp south of the ramp");
  }
}

// the wait tile, or the one beside it while a healer lured onto a teammate would walk through it
function waitSpot(d: DefenderApi): Tile {
  const inTheWay = (on: Tile) =>
    d.game.healers.some(
      (healer) =>
        !healer.dying &&
        healer.target?.kind === "player" &&
        !sameTile(healer.target.position, d.me.position) &&
        holdsUpHealer(d, healer, on, HEALER_LOOKAHEAD),
    );
  return inTheWay(RP_WAIT_TILE) && !inTheWay(OUT_OF_THE_WAY) ? OUT_OF_THE_WAY : RP_WAIT_TILE;
}

/**
 * Stands on the platform in the column of the first lure tile no healer is on, so the 30s, 36s and 42s following the
 * defender each land on a different one for the healer player's spam (user). Standing at x=48 puts them all on (48,24).
 * The defender only moves east, since a step west pulls the landed healers off their tiles.
 */
function* staggerLures(d: DefenderApi): ScriptSteps {
  let column = LURE_TILES[0]!.x;
  // once the 30s, 36s and 42s are dead, there's nothing left to stagger
  while (d.game.healers.some(({ id, dying }) => RPS.includes(id) && !dying)) {
    const open = LURE_TILES.find(
      (lure) => !d.game.healers.some(({ position, dying }) => !dying && sameTile(position, lure)),
    );
    column = Math.max(column, (open ?? LURE_TILES.at(-1)!).x);
    const spot = tile(column, LURE_ROW);
    const heading = d.me.destination !== null && sameTile(d.me.destination, spot);
    yield* sameTile(d.me.position, spot) || heading ? d.wait() : d.send(d.clicks.walk(spot));
  }
}

// stocks, sets up food, hides from the 18s and 24s healers, relures and repairs the trap
function* setUpAndRepair(d: DefenderApi, stockClick: number): ScriptSteps {
  yield* d.waitUntilTime(stockClick);
  yield* d.stock();
  yield* setUpFood(d);
  yield* takeLogs(d);
  yield* d.walkTo(HIDING_TILE);
  yield* d.startWalking(CANNON_PATH);
  yield* hideFromHealerSpawn(d, 18.0);
  yield* d.waitUntil(() => d.me.position.x >= CANNON_TURN_X);
  if (yield* firstTwoGoEast(d)) {
    yield* softCrashSecondRunner(d);
  } else {
    yield* d.walkTo(CANNON_HIDING_TILE);
    yield* hideFromHealerSpawn(d, 24.0);
    yield* relure(d);
  }
  yield* d.walkTo(NEXT_TO_TRAP);
  yield* repairIfNeeded(d, "repaired the trap");
}

function* repairAgain(d: DefenderApi): ScriptSteps {
  // a trap still full here, e.g. after a multikill at 31.8, loses a charge to the runner on the food north of it
  yield* d.waitUntil(() => d.game.traps.east.needsRepair || d.time >= 49.8);
  yield* repairIfNeeded(d, "repaired the trap again");
}

function* dropLastFood(d: DefenderApi): ScriptSteps {
  // when call 2 is the bad food dropped under the trap food, the defender is 1 short of it
  const food = yield* d.hearCall();
  if (d.me.count(food) === 0 && d.game.groundAt(NEXT_TO_TRAP).some((item) => item.kind === food)) {
    yield* d.take(NEXT_TO_TRAP, food);
    d.note("took back the old bad food next to the trap");
  }
  yield* d.waitUntilTime(48.0);
  yield* d.walkTo(EAST_OF_TRAP);
  yield* d.waitUntilTime(49.8);
  yield* d.drop(1);
}

/**
 * Drops bad food under 2 trap foods next to the trap, then a trail on the way to the Henke mainstack. The bad food keeps
 * runners 2 and 3 from multikilling.
 */
function* setUpFood(d: DefenderApi): ScriptSteps {
  yield* d.startWalking(NEXT_TO_TRAP);
  yield* d.waitUntil(() => d.ticksToArrive() === 0);
  const food = yield* d.hearCall();
  yield* d.send(...d.clicks.drop(otherBadFood(d)), ...d.clicks.drop(food, 2), d.clicks.walk(HENKE_TRAIL));
  yield* d.dropOnArrival(1, HENKE_MAINSTACK);
  yield* d.dropOnArrival(5);
}

// a different bad food from the relure's, which is taken back, so the next call's food runs short by at most one. Call it
// once a call is heard
function otherBadFood(d: DefenderApi): Food {
  return FOODS.find((food) => food !== d.heard && food !== d.badFood)!;
}

function* takeLogs(d: DefenderApi): ScriptSteps {
  yield* d.take(EAST_LOGS, "logs");
  yield* d.take(WEST_LOGS, "logs");
}

function* firstTwoGoEast(d: DefenderApi): ScriptSteps<boolean> {
  return (yield* d.firstMovementOf(1)) === "east" && (yield* d.firstMovementOf(2)) === "east";
}

/**
 * Drops the last first call food north-west of the trap without hiding from the 24s healer, then waits on the relure
 * tile. Runner 2 soft crashes on it, so a third east runner can't crash into a fourth west one. The drop has 1 tick of
 * leeway. With no relure food to take back, the defender leaves at 31.8 to block a south runner 3 from the trap food.
 */
function* softCrashSecondRunner(d: DefenderApi): ScriptSteps {
  yield* d.startWalking(NORTH_WEST_OF_TRAP);
  yield* d.dropOnArrival(1, RELURE_TILE);
  yield* d.waitUntilTime(31.8);
}

/**
 * Drops the last first call food next to the trap and bad food on the relure tile, then stands there until 32.4. Drops
 * the bad food first when runner 2 went west.
 */
function* relure(d: DefenderApi): ScriptSteps {
  const lure = d.badFood;
  if ((yield* d.firstMovementOf(2)) === "west") {
    yield* d.startWalking(RELURE_TILE);
    yield* d.dropOnArrival(1, NEXT_TO_TRAP, lure);
    yield* d.dropOnArrival(1, RELURE_TILE);
  } else {
    yield* d.startWalking(NEXT_TO_TRAP);
    yield* d.dropOnArrival(1, RELURE_TILE);
    yield* d.dropOnArrival(1, null, lure);
  }
  yield* d.waitUntilTime(32.4);
  yield* d.take(RELURE_TILE, lure);
}

// at the times a POV shows: on the north-west tile at 38.4, and the relure food drop click at 40.2
function* restockTrapFood(d: DefenderApi): ScriptSteps {
  yield* d.waitUntilTime(37.8);
  yield* d.startWalking(NORTH_WEST_OF_TRAP);
  yield* d.dropOnArrival(5, RELURE_TILE);
  yield* d.waitUntilTime(40.2);
  yield* d.dropOnArrival(RELURE_FOOD, NORTH_OF_TRAP);
}

function* repairIfNeeded(d: DefenderApi, note: string): ScriptSteps {
  if (!d.game.traps.east.needsRepair) {
    d.note("trap already charged");
    return;
  }
  yield* d.repair();
  d.note(note);
}
