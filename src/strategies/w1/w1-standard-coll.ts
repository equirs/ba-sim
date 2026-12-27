import { collectorScript, tile } from "ba-sim";
import { RUN_UP_WEST_START, WEST_OF_RUNNER_SPAWN } from "ba-sim/tiles";

/**
 * Run up west side, blocks the 12s runner from the west.
 * When idle, the def should block runners instead.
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
    yield* c.startWalking(RUN_UP_WEST_START);
    yield* c.waitUntilTime(3.0);
    yield* c.startWalking(tile(25, 46));
    yield* c.waitUntilTime(7.8);
    yield* c.startWalking(WEST_OF_RUNNER_SPAWN);
  },
});
