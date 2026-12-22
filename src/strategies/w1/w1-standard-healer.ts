import { healerScript, tile } from "ba-sim";
import { feedUpTo } from "ba-sim/strats";

/** Puts 1 food on each of the 2 healers. */
export default healerScript({
  id: "w1-standard-healer",
  name: "Standard healer",
  role: "healer",
  waves: [1],
  formats: ["DuoAtt"],
  *run(h) {
    h.keepCalling();
    yield* h.send(h.clicks.stockPoison());
    yield* h.waitUntilTime(2.4);
    yield* h.send(h.clicks.walk(tile(46, 36)));
    // up x=43 as in the other early waves, since the 6s goes to the defender (user)
    yield* h.waitUntilTime(6.6);
    yield* h.send(h.clicks.walk(tile(43, 43)));
    yield* h.waitUntilTime(9.0);
    yield* feedUpTo(h, 1, 1);
    yield* h.waitUntilTime(10.2);
    yield* h.send(h.clicks.walk(tile(42, 44)));
    yield* h.waitUntilTime(12.0);
    yield* feedUpTo(h, 2, 1);
  },
});
