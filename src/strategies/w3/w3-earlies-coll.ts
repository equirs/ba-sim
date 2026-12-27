import { collectorScript, tile, type EggColor, type CollectorApi, type ScriptSteps, type Tile } from "ba-sim";
import { chebyshev, TICK, waveTick } from "ba-sim/utils/basics";
import { FIGHTER_EGG_SIDES, fireWhenReady, groundEggs, takeEggs } from "ba-sim/utils/cannon";
import { defenderLateToWestCannon } from "ba-sim/presets";
import {
  BY_THE_FIGHTER_SPAWN,
  COLLECTOR_CONVERTER,
  EAST_HOPPER,
  EAST_LAUNCHER,
  RUN_UP_WEST_START,
  WEST_HOPPER,
  WEST_LAUNCHER,
  WEST_MOVEMENT_END,
} from "ba-sim/tiles";

/**
 * Run up with attackers, grab eggs from fighters and rangers. Block 6s runner if green/blue.
 * Strat then varies depending on first egg call.
 */
export default collectorScript({
  id: "w3-earlies-coll",
  name: "Earlies coll",
  role: "collector",
  waves: [3],
  formats: ["DuoAtt"],
  *run(c) {
    c.keepCalling();
    yield* c.startWalking(RUN_UP_WEST_START);
    const egg = yield* c.hearCall();
    // e.g. "r" for red
    c.chat(egg.charAt(0));
    const methods = { "red-egg": westCannonRed, "green-egg": convertedRed, "blue-egg": eastCannonBlue };
    yield* methods[egg](c);
  },
});

// leaves enough time to load and reach the launcher
const GIVE_UP_ON_EGGS = 24.0;
// both land on a runner as it spawns
const RED_SHOTS = [30.0, 36.0];

// 4 reds into the west cannon, coll and def each shoot at 30.0 and 36.0
function* westCannonRed(c: CollectorApi): ScriptSteps {
  yield* c.waitUntilTime(3.0);
  yield* c.startWalking(BY_THE_FIGHTER_SPAWN);
  yield* takeEggs(c, 4, () => c.time >= GIVE_UP_ON_EGGS);
  yield* loadAndOpen(c, WEST_HOPPER, WEST_LAUNCHER, "red");
  for (const shot of RED_SHOTS) {
    yield* c.waitUntilTime(shot);
    yield* fireWhenReady(c, "red", "runner");
  }
}

function* loadAndOpen(c: CollectorApi, hopper: Tile, launcher: Tile, color: EggColor): ScriptSteps {
  yield* c.send(c.clicks.loadHopper(hopper));
  yield* c.send(c.clicks.emptyBag(), ...c.clicks.again());
  yield* c.waitUntil(() => c.game.eggsLoaded(color) > 0 || c.me.idle);
  yield* c.send(c.clicks.openLauncher(launcher));
}

const GREEN_SHOT = 36.0;
// def is on the west cannon tile by now if it can shoot at 36.0
const DEFENDER_CHECK = 34.8;

function* convertedRed(c: CollectorApi): ScriptSteps {
  yield* blockWestRunner(c);
  yield* takeGreens(c);
  yield* convert(c);
  // tell the team how many reds came out, e.g. "2r", or that the strat is off
  const reds = c.me.count("red-egg");
  c.chat(reds === 0 ? "abort" : `${reds}r`);
  yield* loadAndOpen(c, WEST_HOPPER, WEST_LAUNCHER, "red");
  // if def is late, shoot a tick late so the shots land together
  yield* c.waitUntilTime(DEFENDER_CHECK);
  const late = defenderLateToWestCannon(c);
  yield* c.waitUntilTime(late ? GREEN_SHOT + TICK : GREEN_SHOT);
  yield* fireWhenReady(c, "red", "runner");
}

// block 6s runner on the last tick of its movement if it goes west
function* blockWestRunner(c: CollectorApi): ScriptSteps {
  yield* c.waitUntilTime(3.0);
  yield* c.startWalking(tile(25, 47));
  // it moves at 9.0, still enough time to reach the tile
  if ((yield* c.firstMovementOf(1)) === "west") {
    yield* c.startWalking(WEST_MOVEMENT_END);
    yield* c.waitUntilTime(10.8);
  }
  yield* c.startWalking(BY_THE_FIGHTER_SPAWN);
}

const distanceFrom = (from: Tile) => (spot: Tile) => chebyshev(from, spot);
// empty the bag this many ticks before the converter, any eggs taken after stay in the bag
const EMPTY_BAG_TICKS_OUT = 3;

// grab greens that can still reach the converter by 26.4. if there are none, wait where a fighter's greens will likely
// drop, otherwise head to the converter
function* takeGreens(c: CollectorApi): ScriptSteps {
  const color = yield* c.hearCall();
  let converting = false;
  while (canStay(c) && !(converting && c.ticksToArrive() <= EMPTY_BAG_TICKS_OUT)) {
    const distance = distanceFrom(c.me.position);
    const [egg] = groundEggs(c, color)
      .filter((spot) => inTime(c, spot, c.tick))
      .sort((p, q) => distance(p) - distance(q));
    const [next] = greensOf(c).sort((p, q) => p.landsOn - q.landsOn || distance(p.spot) - distance(q.spot));
    if (egg !== undefined) {
      converting = false;
      yield* c.send(c.clicks.take(egg, color));
    } else if (next !== undefined) {
      converting = false;
      yield* distance(next.spot) === 0 || !c.me.idle ? c.wait() : c.startWalking(next.spot);
    } else if (converting) {
      yield* c.wait();
    } else {
      converting = true;
      yield* c.send(c.clicks.convertEggs());
    }
  }
}

// latest convert that still loads in time for the 36.0 shot
const CONVERT_BY = 26.4;
const convertByTick = waveTick(CONVERT_BY);

// whether you can wait another tick and still convert by 26.4
function canStay(c: CollectorApi): boolean {
  return c.tick + 1 + c.previewLandings(c.clicks.convertEggs()).length <= convertByTick;
}

// rough run time to the converter, paths there go about straight south
const runTicks = (from: Tile) => Math.ceil((distanceFrom(from)(COLLECTOR_CONVERTER) - 1) / 2);

// whether greens dropping there on that tick can still convert by 26.4
function inTime(c: CollectorApi, spot: Tile, landsOn: number, pickups = 1): boolean {
  const there = Math.max(landsOn, c.tick + Math.ceil(distanceFrom(c.me.position)(spot) / 2));
  return there + pickups + runTicks(spot) <= convertByTick;
}

// ticks from fighter death to eggs dropping
const EGGS_LAND_TICKS = 2;
// each fighter drops 2 greens
const PICKUP_TICKS = 2;

// where a fighter's greens will likely drop and how soon. living ones count as if they die next tick
function greensOf(c: CollectorApi): { spot: Tile; landsOn: number }[] {
  const side = FIGHTER_EGG_SIDES["green-egg"]!;
  return c.game.combatNpcs
    .filter((npc) => npc.kind === "fighter")
    .map((npc) => ({
      spot: tile(npc.position.x + side.x, npc.position.y + side.y),
      landsOn: c.tick + (npc.dying ? 0 : 1) + EGGS_LAND_TICKS,
    }))
    .filter(({ spot, landsOn }) => c.game.isWalkable(spot) && inTime(c, spot, landsOn, PICKUP_TICKS));
}

// convert greens, empty the bag on the way
function* convert(c: CollectorApi): ScriptSteps {
  yield* c.send(c.clicks.convertEggs());
  yield* c.waitUntil(() => c.ticksToArrive() <= EMPTY_BAG_TICKS_OUT, Infinity);
  yield* c.send(c.clicks.emptyBag(), ...c.clicks.again());
  yield* c.waitUntil(() => c.me.count("red-egg") > 0 || (c.me.idle && c.me.count("green-egg") === 0), Infinity);
}

const BLUE_SHOT = 27.0;

function* eastCannonBlue(c: CollectorApi): ScriptSteps {
  yield* blockWestRunner(c);
  yield* takeEggs(c, 1, () => c.time >= GIVE_UP_ON_EGGS);
  yield* loadAndOpen(c, EAST_HOPPER, EAST_LAUNCHER, "blue");
  yield* c.waitUntilTime(BLUE_SHOT);
  yield* c.send(c.clicks.fire("blue", "runner"));
}
