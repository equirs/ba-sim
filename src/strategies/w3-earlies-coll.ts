import {
  teammateScript,
  tile,
  type Command,
  type EggColor,
  type ItemKind,
  type PlayerApi,
  type ScriptSteps,
  type Tile,
} from "ba-sim";
import { defenderLateToWestCannon, fireWhenReady, hearEgg } from "ba-sim/strats";
import {
  COLLECTOR_CONVERTER,
  EAST_HOPPER,
  EAST_LAUNCHER,
  RUN_UP_WEST_START,
  WEST_HOPPER,
  WEST_LAUNCHER,
  WEST_MOVEMENT_END,
} from "ba-sim/tiles";

const BY_FIGHTER_SPAWN = tile(25, 46);
const SEARCH_RADIUS = 8;
// leaves time to load and reach the launcher before the shot
const GIVE_UP_ON_EGGS = 24.0;
// the latest convert that still loads in time for the 36.0 shot (user)
const CONVERT_BY = 26.4;
const TICK = 0.6;
// the tile beside a dying fighter where its eggs of the color most often drop, 2 times in 3 (user)
const EGG_SIDES: Record<string, Tile> = { "red-egg": tile(1, 1), "green-egg": tile(0, -1), "blue-egg": tile(1, -1) };
// both land on a runner spawning that tick
const RED_SHOTS = [30.0, 36.0];
const BLUE_SHOT = 27.0;
const GREEN_SHOT = 36.0;
// when the defender is on the west cannon tile if it shoots at 36.0
const DEFENDER_CHECK = 34.8;

const distanceFrom =
  ({ x, y }: Tile) =>
  (spot: Tile) =>
    Math.max(Math.abs(spot.x - x), Math.abs(spot.y - y));

function nearestCalledEgg(c: PlayerApi, color: string): Tile | undefined {
  const distance = distanceFrom(c.me.position);
  return groundEggs(c, color).sort((p, q) => distance(p) - distance(q))[0];
}

function groundEggs(c: PlayerApi, color: string): Tile[] {
  const { x, y } = c.me.position;
  const spots: Tile[] = [];
  for (let dx = -SEARCH_RADIUS; dx <= SEARCH_RADIUS; dx++) {
    for (let dy = -SEARCH_RADIUS; dy <= SEARCH_RADIUS; dy++) {
      const spot = tile(x + dx, y + dy);
      if (c.game.groundAt(spot).some(({ kind }) => kind === color)) {
        spots.push(spot);
      }
    }
  }
  return spots;
}

// the tile beside the nearest dying fighter where its eggs of the color most often drop
function eggSideOfDyingFighter(c: PlayerApi, color: string): Tile | undefined {
  const distance = distanceFrom(c.me.position);
  const dying = c.game.combatNpcs
    .filter((npc) => npc.kind === "fighter" && npc.dying && distance(npc.position) <= SEARCH_RADIUS)
    .sort((p, q) => distance(p.position) - distance(q.position))[0];
  const side = EGG_SIDES[color]!;
  return dying === undefined ? undefined : tile(dying.position.x + side.x, dying.position.y + side.y);
}

// the click that heads for an egg, or for the likeliest egg tile of a dying fighter, or null to wait
function nextEggClick(c: PlayerApi, color: ItemKind, heading: Tile | undefined): { click: Command; to?: Tile } | null {
  const spot = nearestCalledEgg(c, color);
  const distance = distanceFrom(c.me.position);
  if (spot !== undefined) {
    return heading === undefined || distance(spot) < distance(heading)
      ? { click: c.clicks.take(spot, color), to: spot }
      : null;
  }
  const eggSide = heading === undefined ? eggSideOfDyingFighter(c, color) : undefined;
  if (eggSide !== undefined && distance(eggSide) > 0 && c.game.isWalkable(eggSide)) {
    return { click: c.clicks.walk(eggSide) };
  }
  return null;
}

// takes eggs of the first call dropped by dying fighters and rangers into the bag, turning to eggs that drop closer.
// Waits for eggs beside a dying fighter, where they most likely drop.
function* takeEggs(c: PlayerApi, wanted: number, done: () => boolean): ScriptSteps {
  const color = yield* hearEgg(c);
  let heading: Tile | undefined;
  let bagged = c.me.bagEggs;
  while (c.me.bagEggs < wanted && !done()) {
    if (c.me.bagEggs > bagged || c.me.idle) {
      heading = undefined;
      bagged = c.me.bagEggs;
    }
    const next = nextEggClick(c, color, heading);
    if (next === null) {
      yield* c.wait();
    } else {
      heading = next.to ?? heading;
      yield* c.send(next.click);
    }
  }
}

// ticks until a fighter's eggs land after its death
const EGGS_LAND_TICKS = 2;
// a step onto each of a drop's two greens
const PICKUP_TICKS = 2;
// the bag is emptied this many ticks before the converter, since an egg taken after the empty stays in the bag (user)
const EMPTY_BAG_TICKS_OUT = 3;

const convertByTick = Math.round(CONVERT_BY / TICK);
// the run to a tile beside the converter, roughly, since paths there run about straight south
const runTicks = (from: Tile) => Math.ceil((distanceFrom(from)(COLLECTOR_CONVERTER) - 1) / 2);

// whether waiting another tick still reaches the converter by 26.4
function canStay(c: PlayerApi): boolean {
  return c.tick + 1 + c.previewLandings(c.clicks.convertEggs()).length <= convertByTick;
}

// whether greens landing on the tile and tick still reach the converter by 26.4
function inTime(c: PlayerApi, spot: Tile, landsOn: number, pickups = 1): boolean {
  const there = Math.max(landsOn, c.tick + Math.ceil(distanceFrom(c.me.position)(spot) / 2));
  return there + pickups + runTicks(spot) <= convertByTick;
}

// the tile where a fighter's greens most likely land, and the soonest they can: a dying fighter's 2 ticks after its
// death, a living one's as if it died next tick
function greensOf(c: PlayerApi): { spot: Tile; landsOn: number }[] {
  const side = EGG_SIDES["green-egg"]!;
  return c.game.combatNpcs
    .filter((npc) => npc.kind === "fighter")
    .map((npc) => ({
      spot: tile(npc.position.x + side.x, npc.position.y + side.y),
      landsOn: c.tick + (npc.dying ? 0 : 1) + EGGS_LAND_TICKS,
    }))
    .filter(({ spot, landsOn }) => c.game.isWalkable(spot) && inTime(c, spot, landsOn, PICKUP_TICKS));
}

// takes greens off the floor while each still reaches the converter by 26.4, and waits on the likeliest tile of a
// fighter's greens while they could. With neither, it heads for the converter, watching for greens that land in time.
function* takeGreens(c: PlayerApi): ScriptSteps {
  const color = yield* hearEgg(c);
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
      yield* distance(next.spot) === 0 || !c.me.idle ? c.wait() : c.send(c.clicks.walk(next.spot));
    } else if (converting) {
      yield* c.wait();
    } else {
      converting = true;
      yield* c.send(c.clicks.convertEggs());
    }
  }
}

// converts the greens, emptying the bag on the way
function* convert(c: PlayerApi): ScriptSteps {
  yield* c.send(c.clicks.convertEggs());
  yield* c.waitUntil(() => c.ticksToArrive() <= EMPTY_BAG_TICKS_OUT, Infinity);
  yield* c.send(c.clicks.emptyBag());
  yield* c.waitUntil(() => c.me.count("red-egg") > 0 || (c.me.idle && c.me.count("green-egg") === 0), Infinity);
}

function* loadAndOpen(c: PlayerApi, hopper: Tile, launcher: Tile, color: EggColor): ScriptSteps {
  yield* c.send(c.clicks.loadHopper(hopper));
  yield* c.send(c.clicks.emptyBag());
  yield* c.waitUntil(() => c.game.eggsLoaded(color) > 0 || c.me.idle);
  yield* c.send(c.clicks.openLauncher(launcher));
}

// stops a west 6s runner a tile short of its west movement, then makes way at 10.8
function* blockWestRunner(c: PlayerApi): ScriptSteps {
  yield* c.waitUntilTime(3.0);
  yield* c.send(c.clicks.walk(tile(25, 47)));
  // known once it moves at 9.0, which still leaves time to reach the tile first
  if ((yield* c.firstMovementOf(1)) === "west") {
    yield* c.send(c.clicks.walk(WEST_MOVEMENT_END));
    yield* c.waitUntilTime(10.8);
  }
  yield* c.send(c.clicks.walk(BY_FIGHTER_SPAWN));
}

// 4 reds into the west cannon, for the collector's and defender's shots at 30.0 and 36.0
function* westCannonRed(c: PlayerApi): ScriptSteps {
  yield* c.waitUntilTime(3.0);
  yield* c.send(c.clicks.walk(BY_FIGHTER_SPAWN));
  yield* takeEggs(c, 4, () => c.time >= GIVE_UP_ON_EGGS);
  yield* loadAndOpen(c, WEST_HOPPER, WEST_LAUNCHER, "red");
  for (const shot of RED_SHOTS) {
    yield* c.waitUntilTime(shot);
    yield* fireWhenReady(c, "red", "runner");
  }
}

// converts greens into reds by 26.4 and shoots one from the west cannon at 36.0
function* convertedRed(c: PlayerApi): ScriptSteps {
  yield* blockWestRunner(c);
  yield* takeGreens(c);
  yield* convert(c);
  // tells the team how many reds came out, e.g. "2r", or that the green strat is off (user)
  const reds = c.me.count("red-egg");
  c.chat(reds === 0 ? "abort" : `${reds}r`);
  yield* loadAndOpen(c, WEST_HOPPER, WEST_LAUNCHER, "red");
  // a late defender shoots a tick late, so the shots land together (user)
  yield* c.waitUntilTime(DEFENDER_CHECK);
  const late = defenderLateToWestCannon(c);
  yield* c.waitUntilTime(late ? GREEN_SHOT + TICK : GREEN_SHOT);
  yield* fireWhenReady(c, "red", "runner");
}

// 1 blue from the east cannon at 27.0
function* eastCannonBlue(c: PlayerApi): ScriptSteps {
  yield* blockWestRunner(c);
  yield* takeEggs(c, 1, () => c.time >= GIVE_UP_ON_EGGS);
  yield* loadAndOpen(c, EAST_HOPPER, EAST_LAUNCHER, "blue");
  yield* c.waitUntilTime(BLUE_SHOT);
  yield* c.send(c.clicks.fire("blue", "runner"));
}

/**
 * Runs up the west side and takes eggs from dying fighters and rangers. Red loads 4 into the west cannon and shoots
 * runners spawning at 30.0 and 36.0 with the defender. Green and blue block a west 6s runner first. Green converts its
 * eggs into reds by 26.4 and shoots a runner from the west cannon at 36.0. Blue loads 1 into the east cannon and shoots
 * a runner at 27.0.
 */
export default teammateScript({
  id: "w3-earlies-coll",
  name: "W3 earlies coll",
  role: "collector",
  waves: [3],
  *run(c) {
    c.keepCalling();
    yield* c.send(c.clicks.walk(RUN_UP_WEST_START));
    const egg = yield* hearEgg(c);
    // the team's custom, e.g. "r" for red (user)
    c.chat(egg.charAt(0));
    const methods = { "red-egg": westCannonRed, "green-egg": convertedRed, "blue-egg": eastCannonBlue };
    yield* methods[egg](c);
  },
});
