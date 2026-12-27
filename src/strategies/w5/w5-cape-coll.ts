import { collectorScript, tile, type CollectorApi } from "ba-sim";
import { livingHealer } from "ba-sim/utils/penance";
import { TWO_EAST_OF_TRAP } from "ba-sim/tiles";

// after the 18s spawns, brings a 12s on you to where healer can rp it. if healer didn't swap, wait until just before
// the 24s
const MOVE_UP_FOR_RP = 19.8;
const MOVE_UP = 23.4;
const BY_THE_HEALER = tile(46, 41);

/** Wait east of trap, then move up beside the healer. 19.8 if they swapped to the 8-2 code, otherwise 23.4. */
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

const TWELVE_SECOND = 2;
// a 12s with 7 food on it is this low by now, much higher if healer swapped
const SWAPPED_HEALTH = 25;

// check the 12s's health bar to see if healer swapped the 6s and 12s foods
function healerSwapped(c: CollectorApi): boolean {
  const twelve = livingHealer(c, TWELVE_SECOND);
  return twelve !== undefined && twelve.estimatedHitpoints > SWAPPED_HEALTH;
}
