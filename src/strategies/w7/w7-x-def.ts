import { defenderScript, tile, type DefenderApi, type Food, type ScriptSteps } from "ba-sim";
import { stopWhen } from "ba-sim/utils/basics";
import { shootAtTheCannon, shotsAtHealer, EAST_SIDE_CANNON, shootLeftovers } from "ba-sim/utils/cannon";
import { killLeftoverRunners, midStart, PICKUP_FOOD_TILE, spareBadFood } from "ba-sim/utils/defender";
import { redsCalledFor, xSevenCalledCapeClick } from "ba-sim/presets";
import { EAST_CANNON, EAST_LAUNCHER, EAST_TRAP, NORTH_OF_TRAP } from "ba-sim/tiles";
import { SPAWN_INTERVAL_SECONDS } from "ba-sim/mechanics";

const EMOTE_TILE = tile(EAST_TRAP.x, EAST_TRAP.y + 2);
const MAINSTACK_FOOD = 3;
// 4-5 trap food
const TRAP_FOOD = 5;
// bad food off to the side, runners will eat this before trap food when they search
const OFF_TRAP = tile(47, 39);
const TO_OFF_TRAP = 26.4;
const REPAIR = 30.6;
const RESTOCK = 34.2;
// multi food: 3 on (46,39), step 3s, 2 on (46,36)
const FIRST_MULTI_FOOD = { at: 35.4, to: tile(46, 39), foods: 3 };
const SECOND_MULTI_FOOD = { at: 38.4, to: tile(46, 36), foods: 2 };
const FORTY_TWO = 5;

/**
 * Mid start, zombie hand emote to pick up the food next to trap, stand on trap food. Drop bad food off to the side,
 * repair after the first call, set up the multi east of trap.
 * Lure the 42s down x=43 to the healer, then shoot reds unless runners are left on a broken trap.
 */
export default defenderScript({
  id: "w7-x-def",
  name: "X def",
  role: "defender",
  waves: [7],
  formats: ["DuoAtt"],
  *run(d) {
    d.keepCalling();
    // use whichever bad food you have most of, saves 6 second call foods for the multi
    const pickupFood = yield* midStart(
      d,
      MAINSTACK_FOOD,
      () => EMOTE_TILE,
      () => spareBadFood(d),
    );
    yield* pickUpFood(d, pickupFood);
    yield* d.walkTo(NORTH_OF_TRAP);
    yield* d.drop(TRAP_FOOD);
    yield* d.waitUntilTime(TO_OFF_TRAP);
    yield* d.startWalking(OFF_TRAP);
    yield* d.dropOnArrival(1, NORTH_OF_TRAP, spareBadFood(d));
    yield* d.waitUntilTime(REPAIR);
    if (d.game.traps.east.needsRepair) {
      yield* d.repair("east");
    }
    yield* d.waitUntilTime(RESTOCK);
    yield* d.drop(1);
    for (const { at, to, foods } of [FIRST_MULTI_FOOD, SECOND_MULTI_FOOD]) {
      yield* d.waitUntilTime(at);
      yield* d.startWalking(to);
      yield* d.dropOnArrival(foods);
    }
    yield* lureFortyTwo(d);
    // the multi can break the trap with runners still alive
    const stranded = () => d.game.traps.east.charges === 0 && d.game.runners.some(({ dying }) => !dying);
    const plan = {
      ...shotsAtHealer(d, EAST_LAUNCHER, FORTY_TWO),
      healerShots: redsCalledFor(d, "defender"),
      stallClick: () => xSevenCalledCapeClick(d),
    };
    yield* stopWhen(stranded, shootAtTheCannon(d, EAST_LAUNCHER, plan));
    yield* killLeftoverRunners(d);
    yield* shootLeftovers(d, EAST_SIDE_CANNON);
  },
});

/** Pick up the food next to trap from a tile away, during an emote. */
function* pickUpFood(d: DefenderApi, food: Food): ScriptSteps {
  yield* d.walkTo(EMOTE_TILE);
  yield* d.emote("zombie-hand");
  yield* d.take(PICKUP_FOOD_TILE, food);
}

// 42s follows you down x=43 to the healer
const TOWARD_LURE = tile(43, 32);
const LURE = tile(43, 30);
// Latest you can wait here for the healer to feed the 42s before the 48s sees you. If there's no 42, stay for the 48s
// so it doesn't lure on the healer.
const LEAVE_BEFORE_FORTY_EIGHT = 46.8;
const FORTY_TWO_FOODS = 3;
const FORTY_EIGHT = 48.0;

// stay on x=43 until healer has 3 foods on the 42s, then take it to the cannon
function* lureFortyTwo(d: DefenderApi): ScriptSteps {
  yield* d.startWalking(TOWARD_LURE);
  yield* d.walkTo(LURE);
  const fortyTwo = () => d.game.healer(FORTY_TWO);
  const done = () => fortyTwo() !== undefined && (fortyTwo()!.foodsEaten >= FORTY_TWO_FOODS || fortyTwo()!.dying);
  // if there's a 42s, it's out by 42.6
  const leave = () =>
    d.time < FORTY_EIGHT - SPAWN_INTERVAL_SECONDS || fortyTwo() !== undefined ? LEAVE_BEFORE_FORTY_EIGHT : FORTY_EIGHT;
  yield* d.waitUntil(() => done() || d.time >= leave(), Infinity);
  yield* d.walkTo(EAST_CANNON);
}
