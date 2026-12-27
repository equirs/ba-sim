import { collectorScript, tile, type CollectorApi, type ScriptSteps, type Tile } from "ba-sim";
import { TICK } from "ba-sim/utils/basics";
import {
  clickLandsInStall,
  convertToRed,
  loadReds,
  shootDuringStall,
  takeEggs,
  WEST_SIDE_CANNON,
  fetchEggsForLeftovers,
} from "ba-sim/utils/cannon";
import { runUpWest, type RunUp } from "ba-sim/utils/movement";
import { WEST_HOPPER, WEST_LAUNCHER } from "ba-sim/tiles";
import { WEST_EGG_WAIT } from "ba-sim/tiles/w10";
import { HOPPER_CAP, FIRST_CALL_CHANGE } from "ba-sim/mechanics";

// run-up path, out of healer spawn los
const RUN_UP: RunUp = { start: tile(15, 33), turnX: 18 };

const REDS_WANTED = 6;
const OTHERS_WANTED = 8;
const LEAVE_THE_EGGS = 26.4;
// down the west side to the hopper, out of healer los
const WEST_SIDE = tile(17, 31);
// call this with a full hopper, 2a gets one shot before the cape
const ONE_SHOT_CALL = "1";
// main's stall holds the last red
const KEPT_FOR_STALL = 1;

/**
 * Grab first call eggs by the ranger cave, convert to red after the call changes, load the hopper. Call "1" if you have
 * 5, so 2a can shoot before the cape.
 * Shoot spare reds from 49.8, then during main's stall.
 */
export default collectorScript({
  id: "w10-x-69s-coll",
  name: "X 69s coll",
  role: "collector",
  waves: [10],
  formats: ["DuoAtt"],
  *run(c) {
    c.keepCalling();
    yield* runUpWest(c, WEST_EGG_WAIT, RUN_UP);
    const wanted = (yield* c.hearCall()) === "red-egg" ? REDS_WANTED : OTHERS_WANTED;
    yield* takeEggs(
      c,
      wanted,
      () => c.time >= LEAVE_THE_EGGS - TICK / 2,
      (spot) => unseen(c, spot),
    );
    yield* c.startWalking(WEST_SIDE);
    yield* c.waitUntilTime(FIRST_CALL_CHANGE);
    if (c.me.bagEggs > 0) {
      yield* c.send(c.clicks.emptyBag());
    }
    yield* convertToRed(c);
    yield* loadReds(c, WEST_HOPPER);
    const twoaShoots = c.game.eggsLoaded("red") >= HOPPER_CAP;
    if (twoaShoots) {
      c.chat(ONE_SHOT_CALL);
    }
    yield* c.send(c.clicks.openLauncher(WEST_LAUNCHER));
    yield* shootSpareReds(c, KEPT_FOR_STALL + (twoaShoots ? 1 : 0));
    yield* shootDuringStall(c, WEST_LAUNCHER);
    yield* fetchEggsForLeftovers(c, WEST_SIDE_CANNON);
  },
});

// whether neither healer spawn nor any visible healer can see the tile
function unseen(c: CollectorApi, spot: Tile): boolean {
  const healers = c.game.healers.filter(({ dying }) => !dying);
  return !c.game.healerSpawnCanSee(spot) && healers.every(({ position }) => !c.game.npcCanSee(position, spot));
}

const FIRST_SHOT = 49.8;
// egg flight time plus the next click
const SHOT_INTERVAL = 3.0;

// shoot a red every 3 seconds from 49.8 while more than `kept` are loaded, until the stall
function* shootSpareReds(c: CollectorApi, kept: number): ScriptSteps {
  for (let at = FIRST_SHOT; c.game.eggsLoaded("red") > kept && !clickLandsInStall(c); at += SHOT_INTERVAL) {
    yield* c.waitUntilTime(at);
    if (clickLandsInStall(c)) {
      return;
    }
    yield* c.shoot(WEST_LAUNCHER, "red", "healer");
  }
}
