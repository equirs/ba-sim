import { teammateScript, tile } from "ba-sim";

const WEST_CANNON_RUN = tile(21, 31);
// out of the healer spawn's sight, which keeps the 36s on the collector, and close enough to keep runners rendered
const WEST_WAIT = tile(22, 44);
const NEAR_RUNNER_SPAWN = tile(24, 46);
// in the 42s's sight at its spawn, so it targets the main
const LURE_THE_42S = tile(36, 32);
// down the x = 37 lane, which brings the 42s onto the healer player, 1 north of them
const END_OF_THE_LANE = tile(37, 30);

/** Lures the 42s down the lane to where the healer player already stands to spam the 36s. */
export default teammateScript({
  id: "w6-57s-main",
  name: "57s main",
  role: "attacker",
  waves: [6],
  *run(m) {
    yield* m.send(m.clicks.walk(WEST_CANNON_RUN));
    yield* m.waitUntilTime(2.4);
    yield* m.send(m.clicks.walk(WEST_WAIT));
    yield* m.waitUntilTime(30.0);
    yield* m.send(m.clicks.walk(NEAR_RUNNER_SPAWN));
    yield* m.waitUntilTime(37.2);
    yield* m.send(m.clicks.walk(LURE_THE_42S));
    yield* m.waitUntilTime(42.0);
    yield* m.send(m.clicks.walk(END_OF_THE_LANE));
  },
});
