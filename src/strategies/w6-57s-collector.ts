import { teammateScript, tile, type PlayerApi, type ScriptSteps } from "ba-sim";
import { waitForHealerOut } from "ba-sim/strats";
import { EAST_HOPPER, EAST_LAUNCHER } from "ba-sim/tiles";

const EAST_WALL = tile(47, 34);
const NORTH_EAST_OF_CANNON = tile(43, 30);
// where the 36s spawn lures to, down the x = 37 lane
const LURE_THE_36S = tile(37, 29);
const THIRTY_SIX_SECOND = 5;
// from the 36s's spawn, which gets the lure in place before the collector leaves it
const LOAD_DELAY_TICKS = 9;

// Teams stop shooting once a click would land after the main's stall, which lets the main keep interfaces up for the force.
function stallEndsNextTick({ game }: PlayerApi): boolean {
  return game.stallEndsOn !== null && game.tick + 1 >= game.stallEndsOn;
}

// reds, then greens
function* shootHealers(c: PlayerApi): ScriptSteps {
  while (!stallEndsNextTick(c) && c.game.healers.some((healer) => !healer.dying)) {
    const egg = c.game.eggsLoaded("red") > 0 ? "red" : "green";
    if (c.game.eggsLoaded(egg) === 0) {
      return;
    }
    yield* c.shoot(EAST_LAUNCHER, egg, "healer");
  }
}

/** Lures the 36s, late or not, to just west of the east cannon, then loads the hopper and shoots the healers. */
export default teammateScript({
  id: "w6-57s-collector",
  name: "57s collector",
  role: "collector",
  waves: [6],
  *run(c) {
    // real collectors take these from runner drops on the east side, which isn't scripted yet
    c.standInEggs();
    yield* c.send(c.clicks.walk(EAST_WALL));
    yield* c.waitUntilTime(30.0);
    yield* c.send(c.clicks.walk(NORTH_EAST_OF_CANNON));
    yield* c.waitUntilTime(36.0);
    yield* waitForHealerOut(c, THIRTY_SIX_SECOND);
    const spawned = c.game.tick;
    yield* c.send(c.clicks.walk(LURE_THE_36S));
    yield* c.waitUntil(() => c.game.tick >= spawned + LOAD_DELAY_TICKS, Infinity);
    yield* c.send(c.clicks.loadHopper(EAST_HOPPER));
    yield* c.waitUntil(() => c.game.eggsLoaded("red") > 0, 12);
    yield* shootHealers(c);
  },
});
