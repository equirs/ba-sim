import { healerScript, tile } from "ba-sim";
import { feedUpTo } from "ba-sim/utils/healer";
import { expectFood } from "ba-sim/utils/penance";
import { W1_STANDARD_FOODS } from "ba-sim/presets";

/** 1 food on each healer, ezpz */
export default healerScript({
  id: "w1-standard-healer",
  name: "Standard healer",
  role: "healer",
  waves: [1],
  formats: ["DuoAtt"],
  *run(h) {
    expectFood(h, W1_STANDARD_FOODS);
    h.keepCalling();
    yield* h.send(h.clicks.stockPoison());
    yield* h.waitUntilTime(2.4);
    yield* h.startWalking(tile(46, 36));
    // 6s should lure on def if tick perfect
    yield* h.waitUntilTime(6.6);
    yield* h.startWalking(tile(43, 43));
    yield* h.waitUntilTime(9.0);
    yield* feedUpTo(h, 1, 1);
    yield* h.waitUntilTime(10.2);
    yield* h.startWalking(tile(42, 44));
    yield* h.waitUntilTime(12.0);
    yield* feedUpTo(h, 2, 1);
  },
});
