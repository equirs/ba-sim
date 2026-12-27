import { collectorScript, tile } from "ba-sim";
import { WEST_OF_RUNNER_SPAWN, WEST_MOVEMENT_END, RUN_UP_WEST_START } from "ba-sim/tiles";

/**
 * Wave 2/3 collector with no early egg strats.
 * Block first runner for 1t if it's w, block remaining w runners from spawn.
 * When idle, the def should block runners instead.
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
    yield* d.startWalking(RUN_UP_WEST_START);
    yield* d.waitUntilTime(3.0);
    yield* d.startWalking(tile(25, 46));
    yield* d.waitUntilTime(7.2);
    yield* d.startWalking(WEST_MOVEMENT_END);
    yield* d.waitUntilTime(10.8);
    yield* d.startWalking(WEST_OF_RUNNER_SPAWN);
  },
});
