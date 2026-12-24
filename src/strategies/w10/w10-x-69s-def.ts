import { defenderScript, tile } from "ba-sim";
import { shootDuringStall, WEST_SIDE_CANNON, shootLeftovers } from "ba-sim/utils/cannon";
import { killLeftoverRunners, stackInLoop } from "ba-sim/utils/defender";
import { hideFromHealerSpawn, lureHealerSpawn } from "ba-sim/utils/penance";
import { NORTH_WEST_OF_TRAP, SOUTH_EAST_OF_TRAP, WEST_CANNON, WEST_LAUNCHER, WEST_OF_TRAP } from "ba-sim/tiles";

const TRAP_FOOD = 5;
const LAST_LATE_LURE = 66.0;
// the logs nearer the trap on wave 10
const TEN_LOGS = tile(30, 46);

/**
 * The W10 X strat, for when the healer double overstocks. It stacks the runners like the reg strat, but
 * leaves the loop early so the stack dies together at 49.8 on food south-east of the trap. The defender hides from
 * the 12s, 42s and 48s healers and lures the 54s healer to the west cannon, then shoots during the main's stall.
 */
export default defenderScript({
  id: "w10-x-69s-def",
  name: "X 69s def",
  role: "defender",
  waves: [10],
  formats: ["DuoAtt"],
  *run(d) {
    d.keepCalling();
    // the farthest west that renders the stack on the trap food, out of sight of the healer spawn
    const renderEdge = tile(31, 31);
    // a tile on the way there, out of sight of the 42s healer spawn
    const outOfSight = tile(SOUTH_EAST_OF_TRAP.x - 2, renderEdge.y);
    yield* stackInLoop(d, tile(37, 43));
    yield* d.dropOnArrival(1, tile(38, 41));
    yield* d.waitUntil(() => d.ticksToArrive() === 0);
    yield* d.walkTo(tile(38, 33));
    yield* d.waitUntilTime(37.8);
    yield* d.startWalking(NORTH_WEST_OF_TRAP);
    yield* d.dropOnArrival(1, SOUTH_EAST_OF_TRAP);
    yield* d.dropOnArrival(TRAP_FOOD - 1, outOfSight);
    yield* d.waitUntilOn(outOfSight);
    yield* d.startWalking(renderEdge);
    yield* hideFromHealerSpawn(d, 42.0);
    yield* hideFromHealerSpawn(d, 48.0);
    yield* d.waitUntilTime(49.8);
    yield* d.walkTo(tile(renderEdge.x - 1, renderEdge.y + 1));
    yield* lureHealerSpawn(d, 54.0);
    // a reserve missing at 42, 48 or 54 comes at 60.0, which the defender lures from here too
    if (d.game.healersOut < d.game.healersTotal) {
      yield* lureHealerSpawn(d, 60.0);
      yield* d.waitUntil(() => d.game.healersOut === d.game.healersTotal || d.time >= LAST_LATE_LURE);
    }
    // a runner that left the stack still has to die
    yield* killLeftoverRunners(d, { logs: TEN_LOGS, trapFood: WEST_OF_TRAP });
    yield* d.walkTo(WEST_CANNON);
    yield* d.send(d.clicks.openLauncher(WEST_LAUNCHER));
    yield* shootDuringStall(d, WEST_LAUNCHER);
    yield* shootLeftovers(d, WEST_SIDE_CANNON);
  },
});
