import type { PlayerApi, ScriptSteps, Tile } from "../../core/api";
import { TICK } from "../../core/time";
import { chebyshev, sameTile, tile } from "../../core/tile";
import { AT_CONVERTER, EAST_HOPPER, EAST_LAUNCHER, NORTH_OF_TRAP } from "../../tiles";
import { hearEgg } from "../calls/heard-calls";
import { convertToRed, eggsHeld, HOPPER_CAP, nearestEgg, takeEggs } from "../cannon/collecting";
import { wouldBlockRunner } from "../moving/moving";

// south-west of the trap, off the runners' way
const BY_THE_TRAP = tile(43, 33);
// The way around the south of the cannon to the hopper takes about 5 seconds. One egg loaded by 54.0 lasts the main's
// cape stall, so the collector leaves with what it has by then.
const LEAVE_WITH_ANY = 48.6;
const LEAVE = 51.6;
const AT_LAUNCHER = tile(EAST_LAUNCHER.x, EAST_LAUNCHER.y - 1);

/**
 * Refills a W8 X collector whose eggs all broke converting with the call's eggs that runners dropped around the trap
 * (user), then goes to the launcher. Greens load as they are, since converting them takes until after the main's cape.
 */
export function* takeTrapEggs(c: PlayerApi): ScriptSteps {
  c.note("no reds left, took eggs around the trap");
  yield* c.walkTo(BY_THE_TRAP);
  const color = yield* hearEgg(c);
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
  yield* c.walkTo(AT_LAUNCHER);
}

// empties the bag on the way to the hopper, by the converter for blues, which the shooters have no use for
function* loadBag(c: PlayerApi, blue: boolean): ScriptSteps {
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

// Not the column east of the trap, which runners come down (user), nor past the trap food tile. The defender mustn't get
// phased there.
function offRunnersWay(c: PlayerApi, spot: Tile): boolean {
  const { x, y } = NORTH_OF_TRAP;
  const defender = c.game.players("defender")[0]?.position;
  const onTrapFood = sameTile(spot, NORTH_OF_TRAP) && defender !== undefined && chebyshev(defender, spot) <= 1;
  const aside = spot.x < x || (spot.x === x && spot.y <= y && !onTrapFood);
  return aside && !wouldBlockRunner(c, [c.clicks.walk(spot)]);
}

/** Tells the team how many reds the collector loads, e.g. "5r" (user). */
export function callReds(c: PlayerApi): void {
  c.chat(`${Math.min(c.me.count("red-egg"), HOPPER_CAP)}r`);
}
