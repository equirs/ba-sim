import { teammateScript } from "../sim/scripting/script-info";
import { tile } from "../sim/tile";

// a dead end north of where west runners stop, out of every runner's way
const WAITING_TILE = tile(30, 48);

/** A stand-in collector who walks to a tile and waits there, keeping runners near it rendered. */
export const collectorWaiting = teammateScript({
  id: "collector-waiting",
  name: "Waiting collector",
  role: "collector",
  waves: [6, 9],
  params: { at: { kind: "tile", label: "Waiting tile", default: WAITING_TILE } },
  create({ at }) {
    return function* (c) {
      yield* c.walkTo(at);
    };
  },
});
