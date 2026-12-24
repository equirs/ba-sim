import { collectorScript, tile } from "ba-sim";
import { WEST_OF_RUNNER_SPAWN, WEST_MOVEMENT_END, RUN_UP_WEST_START } from "ba-sim/tiles";

/**
 * Wave 2/3 collector with no early egg strats.
 * Blocks first west runner for 1 tile, blocks remaining west runners from spawn. Idle, it only calls from the spawn, so
 * the defender handles west runners itself.
 */
export default collectorScript({
  id: "w2-eggless-coll",
  name: "Eggless coll",
  role: "collector",
  waves: [2, 3],
  formats: ["DuoAtt"],
  params: { idle: { kind: "toggle", label: "Idle", default: false } },
  *run(d, { idle }) {
    d.keepCalling();
    if (idle) {
      return;
    }
    yield* d.send(d.clicks.walk(RUN_UP_WEST_START));
    yield* d.waitUntilTime(3.0);
    yield* d.send(d.clicks.walk(tile(25, 46)));
    yield* d.waitUntilTime(7.2);
    yield* d.send(d.clicks.walk(WEST_MOVEMENT_END));
    yield* d.waitUntilTime(10.8);
    yield* d.send(d.clicks.walk(WEST_OF_RUNNER_SPAWN));
  },
});
