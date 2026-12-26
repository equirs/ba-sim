import { collectorScript, tile, type CollectorApi } from "ba-sim";
import { livingHealer } from "ba-sim/utils/penance";
import { TWO_EAST_OF_TRAP } from "ba-sim/tiles";

// after the 18s spawns, which brings a 12s on the collector somewhere the healer can rp it after a swap, or before the
// 24s spawns otherwise
const MOVE_UP_FOR_RP = 19.8;
const MOVE_UP = 23.4;
const BY_THE_HEALER = tile(46, 41);
const TWELVE_SECOND = 2;
// a 12s fed 7 by then shows this little health, and one the healer swapped to the 6s shows much more
const SWAPPED_HEALTH = 25;

/** Waits east of the trap, then moves up beside the healer: at 19.8 when the healer swapped to the 8-2 code, else 23.4. */
export default collectorScript({
  id: "w5-cape-coll",
  name: "Cape coll",
  role: "collector",
  waves: [5],
  formats: ["DuoAtt"],
  *run(c) {
    c.keepCalling();
    yield* c.startWalking(TWO_EAST_OF_TRAP);
    yield* c.waitUntilTime(MOVE_UP_FOR_RP);
    if (healerSwapped(c)) {
      c.note("moved up for the 12s's rp");
    } else {
      yield* c.waitUntilTime(MOVE_UP);
    }
    yield* c.walkTo(BY_THE_HEALER);
  },
});

// whether the healer swapped the 6s's and 12s's foods, from the 12s's health bar
function healerSwapped(c: CollectorApi): boolean {
  const twelve = livingHealer(c, TWELVE_SECOND);
  return twelve !== undefined && twelve.estimatedHitpoints > SWAPPED_HEALTH;
}
