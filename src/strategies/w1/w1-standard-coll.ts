import { collectorScript, tile } from "ba-sim";
import { RUN_UP_WEST_START, WEST_OF_RUNNER_SPAWN } from "ba-sim/tiles";

/**
 * Runs up the west side of the arena, blocks the second runner from moving west. Idle, it only calls from the spawn, so
 * the defender blocks instead.
 */
export default collectorScript({
  id: "w1-standard-coll",
  name: "Standard coll",
  role: "collector",
  waves: [1],
  formats: ["DuoAtt"],
  params: { idle: { kind: "toggle", label: "Idle", default: false } },
  *run(c, { idle }) {
    c.keepCalling();
    if (idle) {
      return;
    }
    yield* c.send(c.clicks.walk(RUN_UP_WEST_START));
    yield* c.waitUntilTime(3.0);
    yield* c.send(c.clicks.walk(tile(25, 46)));
    yield* c.waitUntilTime(7.8);
    yield* c.send(c.clicks.walk(WEST_OF_RUNNER_SPAWN));
  },
});
