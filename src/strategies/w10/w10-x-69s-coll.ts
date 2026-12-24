import { teammateScript, tile, type PlayerApi, type ScriptSteps, type Tile } from "ba-sim";
import { TICK } from "ba-sim/utils/basics";
import { hearEgg } from "ba-sim/utils/calls";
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

// the collector's run-up, out of the healer spawn's sight
const RUN_UP: RunUp = { start: tile(15, 33), turnX: 18 };

// beside the ranger cave, out of the healer spawn's sight
const EGG_WAIT = tile(15, 44);
const REDS_WANTED = 6;
const OTHERS_WANTED = 8;
const LEAVE_THE_EGGS = 26.4;
// up the west side to the hopper, out of the healers' sight
const WEST_SIDE = tile(17, 31);
const FIRST_CALL_CHANGE = 30.6;
// a full hopper leaves the 2nd attacker one shot before the cape
const FULL_HOPPER = 5;
const ONE_SHOT_CALL = "1";
const FIRST_SHOT = 49.8;
// a shot's flight and a click again
const SHOT_INTERVAL = 3.0;
// the main's cape stall holds the hopper's last red
const KEPT_FOR_STALL = 1;

/**
 * Wave 10 X. Takes the first call's eggs by the ranger cave out of the healers' sight, converts them to red after the
 * call changes and loads the hopper. With 5 reds it calls "1" for the 2nd attacker's shot before the cape. Shoots spare
 * reds from 49.8, then during the main's stall.
 */
export default teammateScript({
  id: "w10-x-69s-coll",
  name: "X 69s coll",
  role: "collector",
  waves: [10],
  formats: ["DuoAtt"],
  *run(c) {
    c.keepCalling();
    yield* runUpWest(c, EGG_WAIT, RUN_UP);
    const wanted = (yield* hearEgg(c)) === "red-egg" ? REDS_WANTED : OTHERS_WANTED;
    yield* takeEggs(
      c,
      wanted,
      () => c.time >= LEAVE_THE_EGGS - TICK / 2,
      (spot) => unseen(c, spot),
    );
    yield* c.send(c.clicks.walk(WEST_SIDE));
    yield* c.waitUntilTime(FIRST_CALL_CHANGE);
    if (c.me.bagEggs > 0) {
      yield* c.send(c.clicks.emptyBag());
    }
    yield* convertToRed(c);
    yield* loadReds(c, WEST_HOPPER);
    const twoaShoots = c.game.eggsLoaded("red") >= FULL_HOPPER;
    if (twoaShoots) {
      c.chat(ONE_SHOT_CALL);
    }
    yield* c.send(c.clicks.openLauncher(WEST_LAUNCHER));
    yield* shootSpareReds(c, KEPT_FOR_STALL + (twoaShoots ? 1 : 0));
    yield* shootDuringStall(c, WEST_LAUNCHER);
    yield* fetchEggsForLeftovers(c, WEST_SIDE_CANNON);
  },
});

// whether neither the healer spawn nor a healer in view can see the tile
function unseen(c: PlayerApi, spot: Tile): boolean {
  const healers = c.game.healers.filter(({ dying }) => !dying);
  return !c.game.healerSpawnCanSee(spot) && healers.every(({ position }) => !c.game.npcCanSee(position, spot));
}

// shoots a red every 3 seconds from 49.8 while more than `kept` are loaded, until the stall
function* shootSpareReds(c: PlayerApi, kept: number): ScriptSteps {
  for (let at = FIRST_SHOT; c.game.eggsLoaded("red") > kept && !clickLandsInStall(c); at += SHOT_INTERVAL) {
    yield* c.waitUntilTime(at);
    if (clickLandsInStall(c)) {
      return;
    }
    yield* c.shoot(WEST_LAUNCHER, "red", "healer");
  }
}
