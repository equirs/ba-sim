import { healerScript, tile } from "ba-sim";
import { feedUpTo } from "ba-sim/utils/healer";

/** Simple 2-2-4 code, kills healers by 36 */
export default healerScript({
  id: "w2-eggless-healer",
  name: "Eggless healer",
  role: "healer",
  waves: [2],
  formats: ["DuoAtt"],
  codes: [{ text: "W2\n2 2 4", end: 36.0 }],
  *run(h) {
    h.keepCalling();
    yield* h.send(h.clicks.stockPoison());
    yield* h.waitUntilTime(2.4);
    yield* h.send(h.clicks.walk(tile(46, 36)));
    yield* h.waitUntilTime(6.6);
    yield* h.send(h.clicks.walk(tile(43, 43)));
    yield* h.waitUntilTime(9.0);
    yield* feedUpTo(h, 1, 2);
    yield* h.send(h.clicks.walk(tile(42, 44)));
    yield* h.waitUntilTime(12.0);
    yield* feedUpTo(h, 2, 2);
    yield* h.waitUntilTime(18.0);
    yield* feedUpTo(h, 3, 4);
    // move out of the way of runners
    yield* h.walkTo(tile(44, 45));
  },
});
