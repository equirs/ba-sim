import { defenderScript, tile, type DefenderApi, type ScriptSteps } from "ba-sim";
import { chebyshev, TICK } from "ba-sim/utils/basics";
import { killLeftoverRunners, strandedRunners } from "ba-sim/utils/defender";
import { livingHealer, seenMoves } from "ba-sim/utils/penance";
import { badYolo, westTrail, YOLO_LURE_SPOT } from "ba-sim/presets";
import { NORTH_EAST_OF_TRAP, SOUTH_OF_TRAP, TWO_EAST_OF_TRAP } from "ba-sim/tiles";

const TRAP_FOOD = 2;
// step off trap food so the first runner eats, onto the ne food for the rest
const STEP_EAST = 27.0;
const EAST_FOOD = 2;
const CALL_CHANGED = 31.2;
// bad yolo: multi early so there's time to repair for the last runner and lure the 36s
const BAD_MULTI = 36.0;

/**
 * West start trail, 2 food north of trap and the rest ne of it, runners stack from 27.0.
 * Good yolo: multi everything at 42.0. "bad": multi at 36.0, repair, lure the 36s east of cannon.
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

const TWO_NORTH = tile(NORTH_EAST_OF_TRAP.x, NORTH_EAST_OF_TRAP.y + 2);
const THIRTY_SIX_SECOND = 5;
const BAD_RUNNERS_DOWN = 46.2;

// multi at 36.0, repair for the last runner, lure the 36s to the healer until it dies or a runner needs you
function* lureTheThirtySix(d: DefenderApi): ScriptSteps {
  if (eastRunnerComing(d)) {
    // 1 tick detour, any more and you lose the 36s
    yield* d.startWalking(TWO_NORTH);
  }
  yield* d.walkTo(SOUTH_OF_TRAP);
  yield* d.repair("east");
  yield* d.walkTo(YOLO_LURE_SPOT);
  const healerDown = () => d.time >= BAD_RUNNERS_DOWN - TICK / 2 && livingHealer(d, THIRTY_SIX_SECOND) === undefined;
  yield* d.waitUntil(() => d.game.runnersLeft === 0 || healerDown() || strandedRunners(d, BAD_RUNNERS_DOWN), Infinity);
}

// whether an e runner is still on its way to the stack
function eastRunnerComing(d: DefenderApi): boolean {
  return d.game.runners.some(
    ({ id, dying, position }) =>
      id !== d.game.runnersTotal &&
      !dying &&
      seenMoves(d, id)[0] === "east" &&
      chebyshev(position, NORTH_EAST_OF_TRAP) > 1,
  );
}

const MULTI = 42.0;
// runners are dead by now unless one crashed
const RUNNERS_DOWN = 48.0;

function* multikillAll(d: DefenderApi): ScriptSteps {
  yield* d.waitUntilTime(MULTI);
  yield* d.startWalking(TWO_EAST_OF_TRAP);
  yield* d.waitUntil(() => d.game.runnersLeft === 0 || strandedRunners(d, RUNNERS_DOWN), Infinity);
}
