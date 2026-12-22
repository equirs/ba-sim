import type { DefenderApi, ScriptSteps } from "../../core/api";
import { sameTile, tile } from "../../core/tile";
import { NEXT_TO_TRAP, NORTH_OF_TRAP, RUN_UP_WEST_START, WEST_LOGS } from "../../tiles";
import { runUpWest } from "../moving/run-up";
import { PERFECT_STOCK_CLICK, spareBadFood } from "./mid-start";

// the run north stays on x = 24, out of the healer spawn's sight
const WEST_LANE = { start: RUN_UP_WEST_START, turnX: 24 };
// where bad food drops to make room for the logs
const BEFORE_LOGS = tile(24, 43);
const TOWARD_TRAIL = tile(40, 41);
// 2 south of the runner spawn
const SPAWN_MAINSTACK = tile(36, 45);
const MAINSTACK_FOOD = 3;
const TRAIL_FOOD = [tile(41, 39), tile(43, 37)];
const TRAP_FOOD = 4;
const LOGS_TICKS = 30;
// runners wait beside the trap food until the defender steps off it (user)
const STEP_OFF = 25.8;
const LAST_SPAWN = 36.0;
const RUNNERS = 5;

/**
 * Plays the W5 west start, which needs no collector lure and kills a runner by 30.0 on every perm (user). After
 * {@link westTrail}, it steps off the trap food at 25.8 until a runner reaches it, so one eats and the rest stay stacked.
 */
export function* westStart(d: DefenderApi): ScriptSteps {
  yield* westTrail(d, TRAP_FOOD);
  yield* d.waitUntilTime(STEP_OFF);
  yield* letOneRunnerOn(d);
}

/**
 * Runs west and north for the logs, drops a mainstack by the runner spawn and a trail to the trap, then the trap food,
 * and stays on it.
 */
export function* westTrail(d: DefenderApi, trapFood: number): ScriptSteps {
  yield* d.waitUntilTime(PERFECT_STOCK_CLICK);
  yield* d.stock();
  yield* runUpWest(d, BEFORE_LOGS, WEST_LANE);
  yield* d.waitUntilOn(BEFORE_LOGS);
  yield* d.send(...d.clicks.drop(d.badFood), d.clicks.take(WEST_LOGS, "logs"));
  yield* d.waitUntil(() => d.me.count("logs") > 0 || d.me.idle, LOGS_TICKS);
  yield* d.startWalking(TOWARD_TRAIL);
  yield* d.waitUntilOn(SPAWN_MAINSTACK);
  const call = yield* d.hearCall();
  yield* d.send(...d.clicks.drop(spareBadFood(d)), ...d.clicks.drop(call, MAINSTACK_FOOD));
  yield* d.wait();
  yield* d.startWalking(NORTH_OF_TRAP);
  for (const at of TRAIL_FOOD) {
    yield* d.waitUntilOn(at);
    yield* d.send(...d.clicks.drop(yield* d.hearCall()));
  }
  yield* d.dropOnArrival(trapFood);
}

function* letOneRunnerOn(d: DefenderApi): ScriptSteps {
  if (d.game.runnersLeft < RUNNERS) {
    return;
  }
  yield* d.send(d.clicks.walk(NEXT_TO_TRAP));
  const onFood = () => d.game.runners.some(({ position }) => sameTile(position, NORTH_OF_TRAP));
  yield* d.waitUntil(() => onFood() || d.game.runnersLeft < RUNNERS || d.time >= LAST_SPAWN, LOGS_TICKS);
  yield* d.send(d.clicks.walk(NORTH_OF_TRAP));
}
