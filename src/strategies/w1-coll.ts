import { teammateScript, tile } from "ba-sim";
import { RUN_UP_WEST_START, WEST_OF_RUNNER_SPAWN } from "ba-sim/tiles";

/** Runs up the west side of the arena, blocks the second runner from moving west. */
export default teammateScript({
  id: "w1-coll",
  name: "Standard",
  role: "collector",
  waves: [1],
  *run(c) {
    c.keepCalling();
    yield* c.send(c.clicks.walk(RUN_UP_WEST_START));
    yield* c.waitUntilTime(3.0);
    yield* c.send(c.clicks.walk(tile(25, 46)));
    yield* c.waitUntilTime(7.8);
    yield* c.send(c.clicks.walk(WEST_OF_RUNNER_SPAWN));
  },
});
