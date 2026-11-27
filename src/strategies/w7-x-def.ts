import { defenderScript, tile, type DefenderApi, type Food, type ScriptSteps } from "ba-sim";
import { midStart, PICKUP_FOOD_TILE, shootAtTheCannon, shotsAtHealer, spareBadFood } from "ba-sim/strats";
import { EAST_LAUNCHER, EAST_TRAP, NORTH_OF_TRAP } from "ba-sim/tiles";

const EMOTE_TILE = tile(EAST_TRAP.x, EAST_TRAP.y + 2);
const MAINSTACK_FOOD = 3;
// 4-5 trap food (user)
const TRAP_FOOD = 5;
// bad food off the trap, which runners that search then take before the trap food (user)
const OFF_TRAP = tile(47, 39);
const TO_OFF_TRAP = 26.4;
const REPAIR = 30.6;
const RESTOCK = 34.2;
// the multikill's food: 3 on (46,39), then 2 on (46,36) after stepping south 3 tiles (user)
const FIRST_MULTI_FOOD = { at: 35.4, to: tile(46, 39), foods: 3 };
const SECOND_MULTI_FOOD = { at: 38.4, to: tile(46, 36), foods: 2 };
// the 42s follows the defender down the x=43 column to the healer player (user)
const TOWARD_LURE = tile(43, 32);
const LURE = tile(43, 30);
const FORTY_TWO = 5;
// the latest the defender waits there for the healer player's food on the 42s (recording)
const LEAVE_LURE = 46.8;
// beside the east launcher, where penance can't reach, so the 42s stays lured onto the defender by the cannon (user)
const BY_THE_CANNON = tile(40, 33);

/**
 * Wave 7 X. Plays the mid start, picks up the food next to the trap during the zombie hand emote, and holds the trap
 * food. Lays bad food off the trap, repairs after the first call, then sets up the multikill's food east of the trap.
 * Lures the 42s down the x=43 column to the healer player, then shoots reds from the east cannon.
 */
export default defenderScript({
  id: "w7-x-def",
  name: "W7 X def",
  role: "defender",
  waves: [7],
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
    yield* shootAtTheCannon(d, EAST_LAUNCHER, shotsAtHealer(d, EAST_LAUNCHER, FORTY_TWO));
  },
});

/** Picks up the food next to the trap again from a tile away, during an emote. */
function* pickUpFood(d: DefenderApi, food: Food): ScriptSteps {
  yield* d.walkTo(EMOTE_TILE);
  yield* d.emote();
  yield* d.take(PICKUP_FOOD_TILE, food);
}

// stays on the x=43 column until the healer player poisons the 42s (user), then takes it to the cannon
function* lureFortyTwo(d: DefenderApi): ScriptSteps {
  yield* d.startWalking(TOWARD_LURE);
  yield* d.walkTo(LURE);
  const fed = () => d.game.healers.some(({ id, foodsEaten }) => id === FORTY_TWO && foodsEaten > 0);
  yield* d.waitUntil(() => fed() || d.time >= LEAVE_LURE, Infinity);
  yield* d.walkTo(BY_THE_CANNON);
}
