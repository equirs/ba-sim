import { defenderScript, type DefenderApi, type ScriptSteps } from "ba-sim";
import { chebyshev } from "ba-sim/utils/basics";
import { BAD_FOOD_COLOR, GOOD_FOOD_COLOR } from "ba-sim/utils/defender";
import { seenMoves } from "ba-sim/utils/penance";
import { EAST_TRAP, HENKE_TRAIL, SHIR_MAINSTACK, TRAIL, TWO_EAST_OF_TRAP, WEST_OF_RUNNER_SPAWN } from "ba-sim/tiles";

const TRAP_FOOD = 2;
const MAINSTACK_FOOD = 2;
// how long each tutorial shows
const TUTORIAL_TICKS = 3;

const TRAP_DROP = {
  title: "Trap food",
  body: "Drop 2 good food directly on the trap tile. Center food makes it so that you don't need to bump the first runner if it's east.",
};
const TRAIL_DROP = {
  title: "Trail and mainstack",
  body:
    "While not needed for wave 1, you should make a habit of dropping trail food on either of the marked tiles on the way to the mainstack.\n\n" +
    "Drop 2 good food on the Shir mainstack. Shir ms allows the first runner (if it's west) to auto-multi with the other runner.",
};
const BLOCK = {
  title: "Block second runner from going west",
  body:
    "Usually the coll blocks your second runner, but if they're new (or just lazy), you'll have to do it. " +
    "Stand 1w of the spawn cave at 14.4. You can click to move back towards the trap on that tick.",
  conditions: { params: { collector: { idle: true } } },
};
const NO_MULTIKILL = {
  title: "Note",
  body: "The runners weren't e e this time, so they don't need to be multikilled. Rerun the wave with forced e e runner moves to see it happen.",
  simOnly: true,
};
const MULTIKILL = {
  title: "Multikill e e runners",
  body:
    "The runners went e e (blocked w counts as e), which requires you to multikill.\n\n" +
    "Click to step off to mk at 24.0.",
  conditions: { runnerMovements: "e, e" },
};

/**
 * Drop center food so first runner e does not require bumping.
 * Second runner needs to be blocked if w. Coll usually does this, but if not, the def has time to do it.
 * Holds the trap for a multikill only on e e.
 */
export default defenderScript({
  id: "w1-standard-def",
  name: "Standard def",
  role: "defender",
  waves: [1],
  formats: ["DuoAtt"],
  tutorials: [TRAP_DROP, TRAIL_DROP, BLOCK, MULTIKILL],
  *run(d) {
    d.keepCalling();
    yield* d.stock();
    yield* d.startWalking(EAST_TRAP);
    yield* d.waitUntilTime(6.0);
    d.showTutorial(TRAP_DROP, {
      ticks: TUTORIAL_TICKS,
      points: [{ at: { kind: "tile", tile: EAST_TRAP }, label: "2 good", color: GOOD_FOOD_COLOR }],
    });
    yield* d.dropOnArrival(TRAP_FOOD, SHIR_MAINSTACK);
    d.showTutorial(TRAIL_DROP, {
      ticks: TUTORIAL_TICKS,
      points: [
        { at: { kind: "tile", tile: TRAIL }, label: "1 bad", color: BAD_FOOD_COLOR },
        { at: { kind: "tile", tile: HENKE_TRAIL }, color: BAD_FOOD_COLOR },
        { at: { kind: "tile", tile: SHIR_MAINSTACK }, label: "2 good", color: GOOD_FOOD_COLOR },
      ],
    });
    // running skips every other tile, so drop on the first tile the path stops on next to the trail
    yield* d.waitUntil(() => chebyshev(d.me.position, TRAIL) <= 1);
    yield* d.drop(1, d.badFood);
    yield* d.dropOnArrival(MAINSTACK_FOOD);
    yield* d.waitUntilTime(12.0);
    const coll = d.game.players("collector")[0];
    if (coll === undefined || chebyshev(coll.position, WEST_OF_RUNNER_SPAWN) > 5) {
      // collector isn't nearby to block, so def will just do it
      d.showTutorial(BLOCK, {
        ticks: TUTORIAL_TICKS,
        points: [{ at: { kind: "tile", tile: WEST_OF_RUNNER_SPAWN }, label: "Block" }],
      });
      yield* d.walkTo(WEST_OF_RUNNER_SPAWN);
      d.note("west of the runner spawn");
      yield* d.waitUntilTime(14.4);
    }
    if (!(yield* needsMultikill(d))) {
      yield* d.walkTo(TWO_EAST_OF_TRAP);
      yield* d.waitUntilTime(18.6);
      d.showTutorial(NO_MULTIKILL, { ticks: TUTORIAL_TICKS });
      return;
    }
    yield* d.walkTo(EAST_TRAP);
    yield* d.waitUntilTime(18.6);
    d.showTutorial(MULTIKILL, {
      ticks: TUTORIAL_TICKS,
      points: [{ at: { kind: "tile", tile: EAST_TRAP } }],
    });
    d.note("on the trap");
    yield* d.waitUntilTime(24.0);
    yield* d.startWalking(TWO_EAST_OF_TRAP);
  },
});

// Returns whether the runners go e e, where a west for the second runner counts as east since it's blocked. Waits for
// the second runner's first move once the first went east.
function* needsMultikill(d: DefenderApi): ScriptSteps<boolean> {
  if (seenMoves(d, 1)[0] !== "east") {
    return false;
  }
  yield* d.waitUntil(() => seenMoves(d, 2).length > 0, Infinity);
  return seenMoves(d, 2)[0] !== "south";
}
