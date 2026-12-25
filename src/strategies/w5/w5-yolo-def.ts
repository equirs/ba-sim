import { defenderScript, tile, type DefenderApi, type ScriptSteps } from "ba-sim";
import { chebyshev, TICK } from "ba-sim/utils/basics";
import { killLeftoverRunners, strandedRunners } from "ba-sim/utils/defender";
import { livingHealer, seenMoves } from "ba-sim/utils/penance";
import { badYolo, westTrail, YOLO_LURE_SPOT } from "ba-sim/presets";
import { EAST_TRAP, NORTH_EAST_OF_TRAP, TWO_EAST_OF_TRAP } from "ba-sim/tiles";

const TRAP_FOOD = 2;
// steps off the trap food for the first runner to eat, onto the north-east food for the rest
const STEP_EAST = 27.0;
const EAST_FOOD = 2;
const CALL_CHANGED = 31.2;
// when the defender steps off for the multikill: with every runner after a good yolo, or early enough after a bad one to
// repair for the last runner and lure the 36s
const MULTI = 42.0;
const BAD_MULTI = 36.0;
const LAST_RUNNER = 5;
const TWO_NORTH = tile(NORTH_EAST_OF_TRAP.x, NORTH_EAST_OF_TRAP.y + 2);
const SOUTH_OF_TRAP = tile(EAST_TRAP.x, EAST_TRAP.y - 1);
const THIRTY_SIX_SECOND = 5;
// the runners are down by then, unless one crashed
const RUNNERS_DOWN = 48.0;
const BAD_RUNNERS_DOWN = 46.2;

function* multikillAll(d: DefenderApi): ScriptSteps {
  yield* d.waitUntilTime(MULTI);
  yield* d.startWalking(TWO_EAST_OF_TRAP);
  yield* d.waitUntil(() => d.game.runnersLeft === 0 || strandedRunners(d, RUNNERS_DOWN), Infinity);
}

// whether a runner that went east is still on its way down to the stack
function eastRunnerComing(d: DefenderApi): boolean {
  return d.game.runners.some(
    ({ id, dying, position }) =>
      id !== LAST_RUNNER && !dying && seenMoves(d, id)[0] === "east" && chebyshev(position, NORTH_EAST_OF_TRAP) > 1,
  );
}

// multikills the runners stacked by 36.0 and repairs for the last one, then lures the 36s to the healer player until it
// dies or a runner needs the defender
function* lureTheThirtySix(d: DefenderApi): ScriptSteps {
  if (eastRunnerComing(d)) {
    // a tick's detour, since more would lose the 36s
    yield* d.send(d.clicks.walk(TWO_NORTH));
  }
  yield* d.walkTo(SOUTH_OF_TRAP);
  yield* d.repair("east");
  yield* d.walkTo(YOLO_LURE_SPOT);
  const healerDown = () => d.time >= BAD_RUNNERS_DOWN - TICK / 2 && livingHealer(d, THIRTY_SIX_SECOND) === undefined;
  yield* d.waitUntil(() => d.game.runnersLeft === 0 || healerDown() || strandedRunners(d, BAD_RUNNERS_DOWN), Infinity);
}

/**
 * The defender's half of W5 Yolo: the west start's trail with 2 foods north of the trap, and the rest north-east of it,
 * where the runners stack from 27.0. After a good yolo they step off at 42.0 for a multikill of every runner left. After a
 * "bad" call they step off at 36.0, repair and lure the 36s east of the cannon.
 */
export default defenderScript({
  id: "w5-yolo-def",
  name: "Yolo def",
  role: "defender",
  waves: [5],
  formats: ["DuoAtt"],
  *run(d) {
    d.keepCalling();
    yield* westTrail(d, TRAP_FOOD);
    yield* d.waitUntilTime(STEP_EAST);
    yield* d.startWalking(NORTH_EAST_OF_TRAP);
    yield* d.dropOnArrival(EAST_FOOD);
    yield* d.waitUntilTime(CALL_CHANGED);
    yield* d.drop(1);
    yield* d.waitUntilTime(BAD_MULTI);
    yield* badYolo(d) ? lureTheThirtySix(d) : multikillAll(d);
    yield* killLeftoverRunners(d);
  },
});
