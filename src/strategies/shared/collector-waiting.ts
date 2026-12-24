import { collectorScript, tile } from "ba-sim";

// a dead end north of where west runners stop, out of every runner's way
const WAITING_TILE = tile(30, 48);

/** A stand-in collector who walks to a tile and waits there, keeping runners near it rendered. */
export default collectorScript({
  id: "collector-waiting",
  name: "Waiting collector",
  role: "collector",
  waves: [5, 6, 9],
  formats: ["DuoAtt"],
  params: { at: { kind: "tile", label: "Waiting tile", default: WAITING_TILE } },
  *run(c, { at }) {
    c.keepCalling();
    yield* c.walkTo(at);
  },
});
