import { callReds } from "../../utils/cannon/red-calls";
import type { CollectorApi, ScriptSteps, Tile } from "../../core/api";
import { TICK } from "../../core/time";
import { chebyshev, sameTile, tile } from "../../core/tile";
import { AT_CONVERTER, EAST_CANNON, EAST_HOPPER, NORTH_OF_TRAP } from "../../tiles";
import { convertToRed, eggsHeld, nearestEgg, takeEggs } from "../../utils/cannon/collecting";
import { wouldBlockRunner } from "../../utils/movement/moving";
import { HOPPER_CAP } from "../../mechanics";

// sw of trap, out of runner paths
const BY_THE_TRAP = tile(43, 33);
// Takes ~5 seconds to go around the south of the cannon to the hopper. One egg loaded by 54.0 is enough for main's
// stall, so leave with whatever you have.
const LEAVE_WITH_ANY = 48.6;
const LEAVE = 51.6;

/**
 * If all your eggs broke converting, grab eggs that runners dropped around trap, then go to the launcher. Load greens
 * as is, there's no time to convert before main's cape.
 */
export function* takeTrapEggs(c: CollectorApi): ScriptSteps {
  c.note("no reds left, took eggs around the trap");
  yield* c.walkTo(BY_THE_TRAP);
  const color = yield* c.hearCall();
  const allowed = (spot: Tile) => offRunnersWay(c, spot);
  const done = () => {
    const any =
      c.me.bagEggs > 0 && (c.time >= LEAVE_WITH_ANY - TICK / 2 || nearestEgg(c, color, { allowed }) === undefined);
    return any || c.time >= LEAVE - TICK / 2;
  };
  yield* takeEggs(c, HOPPER_CAP, done, allowed);
  if (c.me.bagEggs > 0) {
    yield* loadBag(c, color === "blue-egg");
  }
  yield* c.walkTo(EAST_CANNON);
}

// Stay off the column east of trap (runners come down it) and don't go past trap food, you'd phase the def.
function offRunnersWay(c: CollectorApi, spot: Tile): boolean {
  const { x, y } = NORTH_OF_TRAP;
  const defender = c.game.players("defender")[0]?.position;
  const onTrapFood = sameTile(spot, NORTH_OF_TRAP) && defender !== undefined && chebyshev(defender, spot) <= 1;
  const aside = spot.x < x || (spot.x === x && spot.y <= y && !onTrapFood);
  return aside && !wouldBlockRunner(c, [c.clicks.walk(spot)]);
}

// empty the bag on the way to the hopper. go by the converter if they're blue, blues are useless here
function* loadBag(c: CollectorApi, blue: boolean): ScriptSteps {
  if (blue) {
    yield* c.send(c.clicks.emptyBag(), c.clicks.walk(AT_CONVERTER));
    yield* c.waitUntilOn(AT_CONVERTER);
    yield* convertToRed(c);
  } else {
    yield* c.send(c.clicks.emptyBag());
  }
  const eggs = eggsHeld(c);
  if (c.me.count("red-egg") > 0) {
    callReds(c);
  }
  if (eggs > 0) {
    yield* c.send(c.clicks.loadHopper(EAST_HOPPER));
    yield* c.waitUntil(() => eggsHeld(c) < eggs);
  }
}
