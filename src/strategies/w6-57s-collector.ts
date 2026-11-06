import { teammateScript, tile } from "ba-sim";

const EAST_WALL = tile(47, 34);
const NORTH_EAST_OF_CANNON = tile(43, 30);
// where the 36s spawn lures to, down the x = 37 lane
const LURE_THE_36S = tile(37, 29);
// on the east cannon platform, which holds the 36s against its west wall
const ON_THE_CANNON = tile(41, 33);

/** Lures the 36s, which only the collector can be seen by at its spawn, to just west of the east cannon. */
export default teammateScript({
  id: "w6-57s-collector",
  name: "57s collector",
  role: "collector",
  waves: [6],
  *run(c) {
    yield* c.send(c.clicks.walk(EAST_WALL));
    yield* c.waitUntilTime(30.0);
    yield* c.send(c.clicks.walk(NORTH_EAST_OF_CANNON));
    yield* c.waitUntilTime(36.0);
    yield* c.send(c.clicks.walk(LURE_THE_36S));
    yield* c.waitUntilTime(41.4);
    yield* c.send(c.clicks.walk(ON_THE_CANNON));
  },
});
