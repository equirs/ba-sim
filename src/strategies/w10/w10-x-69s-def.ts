import { defenderScript, tile } from "ba-sim";
import { shootDuringStall, WEST_SIDE_CANNON, shootLeftovers } from "ba-sim/utils/cannon";
import { killLeftoverRunners, setUpAutoMulti } from "ba-sim/utils/defender";
import { checkHiddenAtSpawn, checkSeenAtSpawn } from "ba-sim/utils/penance";
import { NORTH_WEST_OF_TRAP, SOUTH_EAST_OF_TRAP, WEST_CANNON, WEST_LAUNCHER, WEST_OF_TRAP } from "ba-sim/tiles";
import { EAST_LOGS, RENDER_EDGE } from "ba-sim/tiles/w10";

const TRAP_FOOD = 5;
const LAST_LATE_LURE = 66.0;

/**
 * X strat for wave 10, needs healer to double overstock. Same auto multi setup as Reg, but cut it short so they
 * die together at 49.8 on food se of trap.
 * Hide from the 12s, 42s and 48s, lure the 54s to the west cannon, shoot during main's stall.
 */
export default defenderScript({
  id: "w10-x-69s-def",
  name: "X 69s def",
  role: "defender",
  waves: [10],
  formats: ["DuoAtt"],
  *run(d) {
    d.keepCalling();
    // on the way there, out of the 42s's los
    const outOfSight = tile(SOUTH_EAST_OF_TRAP.x - 2, RENDER_EDGE.y);
    yield* setUpAutoMulti(d, tile(37, 43));
    yield* d.dropOnArrival(1, tile(38, 41));
    yield* d.waitUntil(() => d.ticksToArrive() === 0);
    yield* d.walkTo(tile(38, 33));
    yield* d.waitUntilTime(37.8);
    yield* d.startWalking(NORTH_WEST_OF_TRAP);
    yield* d.dropOnArrival(1, SOUTH_EAST_OF_TRAP);
    yield* d.dropOnArrival(TRAP_FOOD - 1, outOfSight);
    yield* d.waitUntilOn(outOfSight);
    yield* d.startWalking(RENDER_EDGE);
    yield* checkHiddenAtSpawn(d, 42.0);
    yield* checkHiddenAtSpawn(d, 48.0);
    yield* d.waitUntilTime(49.8);
    yield* d.walkTo(tile(RENDER_EDGE.x - 1, RENDER_EDGE.y + 1));
    yield* checkSeenAtSpawn(d, 54.0);
    // if a reserve is missing at 42, 48 or 54, it comes at 60.0. lure that from here too
    if (d.game.healersOut < d.game.healersTotal) {
      yield* checkSeenAtSpawn(d, 60.0);
      yield* d.waitUntil(() => d.game.healersOut === d.game.healersTotal || d.time >= LAST_LATE_LURE);
    }
    // kill any runner that left the stack
    yield* killLeftoverRunners(d, { logs: EAST_LOGS, trapFood: WEST_OF_TRAP });
    yield* d.walkTo(WEST_CANNON);
    yield* d.send(d.clicks.openLauncher(WEST_LAUNCHER));
    yield* shootDuringStall(d, WEST_LAUNCHER);
    yield* shootLeftovers(d, WEST_SIDE_CANNON);
  },
});
