import { teammateScript, tile } from "ba-sim";
import { RUN_UP_WEST_START, WEST_OF_RUNNER_SPAWN } from "ba-sim/tiles";

/** Runs through the west side of the arena to block the runner spawn's west side, with no reactions. */
export default teammateScript({
  id: "w1-coll-block-collector",
  name: "Coll block collector",
  role: "collector",
  waves: [1],
  *run(c) {
    yield* c.send(c.clicks.walk(RUN_UP_WEST_START));
    yield* c.waitUntilTime(3.0);
    yield* c.send(c.clicks.walk(tile(25, 46)));
    yield* c.waitUntilTime(7.8);
    yield* c.send(c.clicks.walk(WEST_OF_RUNNER_SPAWN));
  },
});
