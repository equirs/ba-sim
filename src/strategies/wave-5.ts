import { EAST_TRAP, WAVES_ONE_TO_NINE } from "../sim/arena-layout";
import type { Food } from "../sim/items";
import type { DefenderApi } from "../sim/scripting/defender-api";
import type { DefenderScript, ScriptSteps } from "../sim/scripting/script";
import { defenderScript, teammateScript } from "../sim/scripting/script-info";
import { sameTile, tile } from "../sim/tile";
import { midStart, PICKUP_FOOD_TILE, STOCK_CLICK } from "./mid-start";
import { NORTH_WEST_OF_TRAP } from "./henke";
import { EAST_OF_TRAP, NORTH_OF_TRAP } from "./tiles";

const RUNNER_SPAWN = WAVES_ONE_TO_NINE.runnerSpawn;

const EMOTE_TILE = tile(EAST_TRAP.x, EAST_TRAP.y + 2);
// food under the defender while the runners wait, picked up before restocking the trap
const DECOY = tile(EAST_TRAP.x, EAST_TRAP.y + 4);
/** The last tile of a west movement, where a collector blocks the last runner so it stops a tile short. */
export const WEST_MOVEMENT_END = tile(RUNNER_SPAWN.x - 5, RUNNER_SPAWN.y);
// with 3, a fourth west runner finds the mainstack empty and eats the bad food next to it
const MAINSTACK_FOOD = 4;

// by the fighter spawn cave
const FIGHTER_CAVE = tile(24, 46);
const LAST_RUNNER = 5;

// the stall starts on the call change tick, so the first call holds until 39.0
const CAPE_CLICK = 30.0;

/**
 * The advanced wave 5 strat, which kills every runner by 45.0. A runner has to die by 30.0 for the reserve
 * to spawn then. The defender stocks after calling, sets up on the way to the logs and the Henke mainstack, then
 * holds the trap food for a multikill at 42.0. The main extends the first call to 39.0, and an attacker blocks a last
 * west runner.
 */
export const capeWaveFive = defenderScript({
  id: "w5-cape-45s",
  name: "Cape 45s",
  role: "defender",
  waves: [5],
  params: { stockClick: STOCK_CLICK },
  create: ({ stockClick }) => capeScript(stockClick),
});

/** The main, who scrolls and stalls the wave with the Herblore cape emote. */
export const mainStallingWithCape = teammateScript({
  id: "w5-cape-main",
  name: "Herblore cape stall",
  role: "attacker",
  waves: [5],
  params: {},
  create() {
    return function* (m) {
      yield* m.walkTo(FIGHTER_CAVE);
      yield* m.waitUntilTime(CAPE_CLICK);
      yield* m.stall("herblore-cape");
    };
  },
});

/** An attacker who waits by the fighter cave, then blocks the last runner's west movement once it spawns. */
export const attackerBlockingLastWest = teammateScript({
  id: "w5-block-last-west",
  name: "Block a last west runner",
  role: "attacker",
  waves: [5],
  params: {},
  create() {
    return function* (a) {
      yield* a.walkTo(FIGHTER_CAVE);
      yield* a.waitUntil(() => a.game.runner(LAST_RUNNER) !== undefined);
      yield* a.walkTo(WEST_MOVEMENT_END);
      a.note("attacker blocking");
    };
  },
});

function capeScript(stockClick: number): DefenderScript {
  return function* (d) {
    const pickupFood = yield* midStart(d, { stockClick, mainstackFood: MAINSTACK_FOOD }, () => EMOTE_TILE);
    yield* pickUpFood(d, pickupFood);
    const { lastWentWest, firstCall, missing } = yield* holdTrapFood(d);
    // a free movement ends by the cycle start, so a blocked west runner is a tile short by now
    yield* d.waitUntilTime(36.0);
    const lastUnblockedWest =
      lastWentWest && sameTile(d.game.runner(LAST_RUNNER)?.position ?? RUNNER_SPAWN, WEST_MOVEMENT_END);
    if (missing > 0) {
      yield* d.waitUntil(() => d.call !== firstCall);
      yield* d.dropCall(missing);
    }
    d.note("restocked the trap food");
    yield* d.waitUntilTime(42.0);
    yield* d.startWalking(EAST_OF_TRAP);
    if (lastUnblockedWest) {
      // the multikill breaks the trap's last charge, so a repair finishing after it charges the trap for the last runner
      yield* d.waitUntil(() => d.game.runners.some((runner) => runner.dying));
      yield* d.repair();
      d.note("repaired the trap");
    }
  };
}

/** Picks up the food next to the trap again from a tile away, during an emote. */
function* pickUpFood(d: DefenderApi, food: Food): ScriptSteps {
  yield* d.walkTo(EMOTE_TILE);
  yield* d.emote();
  yield* d.take(PICKUP_FOOD_TILE, food);
  d.note("picked up the food");
}

/**
 * Stands on trap food until 27.0, then on a decoy until 32.4, and restocks the trap food with the first call's food
 * still held, which includes the food picked up during the emote and the decoy. A last west runner gets food north-west
 * of the trap first. Returns whether the last runner went west, and how much trap food is missing until the second
 * call.
 */
function* holdTrapFood(d: DefenderApi): ScriptSteps<{ lastWentWest: boolean; firstCall: Food; missing: number }> {
  yield* d.startWalking(NORTH_OF_TRAP);
  yield* d.dropCallOnArrival(1);
  yield* d.waitUntilTime(27.0);
  const decoy = d.call;
  yield* d.startWalking(DECOY);
  yield* d.dropCallOnArrival(1);
  yield* d.waitUntilTime(32.4);
  yield* d.take(DECOY, decoy);
  const lastWentWest = (yield* d.firstMovementOf(LAST_RUNNER)) === "west";
  const firstCall = d.call;
  if (lastWentWest) {
    yield* d.startWalking(NORTH_WEST_OF_TRAP);
    yield* d.dropCallOnArrival(1);
  }
  const trapFood = lastWentWest ? 3 : 4;
  const held = Math.min(trapFood, d.me.count(firstCall));
  yield* d.startWalking(NORTH_OF_TRAP);
  yield* d.dropCallOnArrival(held);
  return { lastWentWest, firstCall, missing: trapFood - held };
}
