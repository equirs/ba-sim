import {
  defenderScript,
  hideFromHealerSpawn,
  lureHealerSpawn,
  NORTH_WEST_OF_TRAP,
  SOUTH_EAST_OF_TRAP,
  stackInLoop,
  tile,
  WEST_CANNON,
} from "ba-sim";

const TRAP_FOOD = 5;

/**
 * The Tordont dbl 10 strat, for when the healer double overstocks. It stacks the runners like the reg strat, but
 * leaves the loop early so the stack dies together at 49.8 on food south-east of the trap. The defender hides from
 * the 12s, 42s and 48s healers and lures the 54s healer to the west cannon.
 */
export default defenderScript({
  id: "w10-tordont-dbl",
  name: "Tordont dbl",
  role: "defender",
  waves: [10],
  params: {},
  create() {
    // the farthest west that renders the stack on the trap food, out of sight of the healer spawn
    const renderEdge = tile(31, 31);
    // a tile on the way there, out of sight of the 42s healer spawn
    const outOfSight = tile(SOUTH_EAST_OF_TRAP.x - 2, renderEdge.y);
    return function* (d) {
      yield* stackInLoop(d, tile(37, 43));
      yield* d.dropCallOnArrival(1, () => tile(38, 41));
      yield* d.waitUntil(() => d.ticksToArrive() === 0);
      yield* d.walkTo(tile(38, 35));
      yield* d.waitUntilTime(37.8);
      yield* d.startWalking(NORTH_WEST_OF_TRAP);
      yield* d.dropCallOnArrival(1, () => SOUTH_EAST_OF_TRAP);
      yield* d.dropCallOnArrival(TRAP_FOOD - 1, () => outOfSight);
      yield* d.waitUntilOn(outOfSight);
      yield* d.startWalking(renderEdge);
      yield* hideFromHealerSpawn(d, 42.0);
      yield* hideFromHealerSpawn(d, 48.0);
      yield* d.waitUntilTime(49.8);
      yield* d.walkTo(tile(renderEdge.x - 1, renderEdge.y + 1));
      yield* lureHealerSpawn(d, 54.0);
      yield* d.walkTo(WEST_CANNON);
    };
  },
});
