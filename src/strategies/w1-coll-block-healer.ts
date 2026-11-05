import { healerScript, tile } from "ba-sim";

/** Stocks and walks up in time to poison each healer once, a 1-1 code, on the 12.0 spawn as it appears. */
export default healerScript({
  id: "w1-coll-block-healer",
  name: "Coll block healer",
  role: "healer",
  waves: [1],
  *run(h) {
    yield* h.send(h.clicks.stockPoison());
    yield* h.waitUntilTime(2.4);
    yield* h.send(h.clicks.walk(tile(46, 36)));
    yield* h.waitUntilTime(8.4);
    yield* h.send(h.clicks.walk(tile(45, 41)));
    yield* h.waitUntilTime(9.0);
    yield* h.send(h.clicks.feed(1, h.game.poisonCall));
    yield* h.waitUntilTime(10.2);
    yield* h.send(h.clicks.walk(tile(42, 44)));
    yield* h.waitUntilTime(12.0);
    yield* h.send(h.clicks.feed(2, h.game.poisonCall));
  },
});
