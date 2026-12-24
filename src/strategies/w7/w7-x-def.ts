import { defenderScript, tile, type DefenderApi, type Food, type ScriptSteps } from "ba-sim";
import { stopWhen } from "ba-sim/utils/basics";
import { shootAtTheCannon, shotsAtHealer, EAST_SIDE_CANNON, shootLeftovers } from "ba-sim/utils/cannon";
import { killLeftoverRunners, midStart, PICKUP_FOOD_TILE, spareBadFood } from "ba-sim/utils/defender";
import { redsCalledFor, xSevenCalledCapeClick } from "ba-sim/presets";
import { EAST_LAUNCHER, EAST_TRAP, NORTH_OF_TRAP } from "ba-sim/tiles";

const EMOTE_TILE = tile(EAST_TRAP.x, EAST_TRAP.y + 2);
const MAINSTACK_FOOD = 3;
// 4-5 trap food
const TRAP_FOOD = 5;
// bad food off the trap, which runners that search then take before the trap food
const OFF_TRAP = tile(47, 39);
const TO_OFF_TRAP = 26.4;
const REPAIR = 30.6;
const RESTOCK = 34.2;
// the multikill's food: 3 on (46,39), then 2 on (46,36) after stepping south 3 tiles
const FIRST_MULTI_FOOD = { at: 35.4, to: tile(46, 39), foods: 3 };
const SECOND_MULTI_FOOD = { at: 38.4, to: tile(46, 36), foods: 2 };
// the 42s follows the defender down the x=43 column to the healer player
const TOWARD_LURE = tile(43, 32);
const LURE = tile(43, 30);
const FORTY_TWO = 5;
// The latest the defender waits there for the healer player's food on the 42s, so a 48s doesn't see them. With no 42
// spawn, they stay for the 48s, the code's 5th, so it doesn't lure onto the healer player.
const LEAVE_BEFORE_FORTY_EIGHT = 46.8;
const FORTY_TWO_FOODS = 3;
const FORTY_EIGHT = 48.0;
const SPAWN_CHECKS = 6.0;
// beside the east launcher, where penance can't reach, so the 42s stays lured onto the defender by the cannon
const BY_THE_CANNON = tile(40, 33);

/**
 * Wave 7 X. Plays the mid start, picks up the food next to the trap during the zombie hand emote, and holds the trap
 * food. Lays bad food off the trap, repairs after the first call, then sets up the multikill's food east of the trap.
 * Lures the 42s down the x=43 column to the healer player, then shoots reds from the east cannon until runners are left
 * on a broken trap.
 */
export default defenderScript({
  id: "w7-x-def",
  name: "X def",
  role: "defender",
  waves: [7],
  formats: ["DuoAtt"],
  *run(d) {
    d.keepCalling();
    // bad food from whichever the defender holds most of, which keeps 6 of the second call's for the multikill
    const pickupFood = yield* midStart(
      d,
      MAINSTACK_FOOD,
      () => EMOTE_TILE,
      () => spareBadFood(d),
    );
    yield* pickUpFood(d, pickupFood);
    yield* d.walkTo(NORTH_OF_TRAP);
    yield* d.drop(TRAP_FOOD, undefined, TRAP_FOOD);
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
    // a multikill can break the trap with runners still alive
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

/** Picks up the food next to the trap again from a tile away, during an emote. */
function* pickUpFood(d: DefenderApi, food: Food): ScriptSteps {
  yield* d.walkTo(EMOTE_TILE);
  yield* d.emote();
  yield* d.take(PICKUP_FOOD_TILE, food);
}

// Stays on the x=43 column until the healer player poisons the 42s 3 times, then takes it to the cannon
function* lureFortyTwo(d: DefenderApi): ScriptSteps {
  yield* d.startWalking(TOWARD_LURE);
  yield* d.walkTo(LURE);
  const fortyTwo = () => d.game.healer(FORTY_TWO);
  const done = () => fortyTwo() !== undefined && (fortyTwo()!.foodsEaten >= FORTY_TWO_FOODS || fortyTwo()!.dying);
  // the 5th is out by 42.6 when it spawned at 42.0
  const leave = () =>
    d.time < FORTY_EIGHT - SPAWN_CHECKS || fortyTwo() !== undefined ? LEAVE_BEFORE_FORTY_EIGHT : FORTY_EIGHT;
  yield* d.waitUntil(() => done() || d.time >= leave(), Infinity);
  yield* d.walkTo(BY_THE_CANNON);
}
