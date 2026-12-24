import type { Command, ItemKind, PlayerApi, ScriptSteps, Tile } from "../../core/api";
import { chebyshev, sameTile, tile } from "../../core/tile";
import { AT_CONVERTER, EAST_CANNON_APPROACH, HIDDEN_RUN } from "../../tiles";
import { hearEgg, heardEgg } from "../calls/heard-calls";

const SEARCH_RADIUS = 8;

/**
 * The tile beside a dying fighter where its eggs of each color most often drop, 2 times in 3.
 *
 * @category Picking up eggs
 */
export const FIGHTER_EGG_SIDES: Readonly<Record<string, Tile>> = {
  "red-egg": tile(1, 1),
  "green-egg": tile(0, -1),
  "blue-egg": tile(1, -1),
};

const distanceFrom = (from: Tile) => (spot: Tile) => chebyshev(from, spot);

/**
 * Returns the tiles within the radius of the player with an egg of the color on the ground.
 *
 * @category Picking up eggs
 */
export function groundEggs(c: PlayerApi, color: string | null, radius = SEARCH_RADIUS): Tile[] {
  const { x, y } = c.me.position;
  const spots: Tile[] = [];
  for (let dx = -radius; dx <= radius; dx++) {
    for (let dy = -radius; dy <= radius; dy++) {
      const spot = tile(x + dx, y + dy);
      if (c.game.groundAt(spot).some(({ kind }) => kind === color)) {
        spots.push(spot);
      }
    }
  }
  return spots;
}

/**
 * Returns whether the player may head for a tile, e.g. one out of the healer spawn's sight.
 *
 * @category Picking up eggs
 */
export type EggTileFilter = (spot: Tile) => boolean;

/**
 * Where an egg search looks: within the radius, on the tiles the filter allows.
 *
 * @category Picking up eggs
 */
export interface EggSearch {
  readonly radius?: number;
  readonly allowed?: EggTileFilter;
}

/**
 * Returns the nearest tile with an egg of the color on the ground, if any.
 *
 * @category Picking up eggs
 */
export function nearestEgg(c: PlayerApi, color: string | null, { radius, allowed }: EggSearch = {}): Tile | undefined {
  const distance = distanceFrom(c.me.position);
  return groundEggs(c, color, radius)
    .filter(allowed ?? (() => true))
    .sort((p, q) => distance(p) - distance(q))[0];
}

/**
 * Returns the tick a take click on the tile now lands on, running there.
 *
 * @category Picking up eggs
 */
export function pickupLandsOn(c: PlayerApi, spot: Tile): number {
  return c.game.tick + Math.ceil(chebyshev(c.me.position, spot) / 2) + 1;
}

// the tile beside the nearest dying fighter where its eggs of the color most often drop
function eggSideOfDyingFighter(c: PlayerApi, color: string): Tile | undefined {
  const distance = distanceFrom(c.me.position);
  const dying = c.game.combatNpcs
    .filter((npc) => npc.kind === "fighter" && npc.dying && distance(npc.position) <= SEARCH_RADIUS)
    .sort((p, q) => distance(p.position) - distance(q.position))[0];
  const side = FIGHTER_EGG_SIDES[color]!;
  return dying === undefined ? undefined : tile(dying.position.x + side.x, dying.position.y + side.y);
}

// the click that heads for an egg, or for the likeliest egg tile of a dying fighter, or null to wait
function nextEggClick(
  c: PlayerApi,
  color: ItemKind,
  heading: Tile | undefined,
  allowed: EggTileFilter,
): { click: Command; to?: Tile } | null {
  const spot = nearestEgg(c, color, { allowed });
  const distance = distanceFrom(c.me.position);
  // a take that lands after the call change would explode
  if (spot !== undefined && pickupLandsOn(c, spot) >= c.game.nextCallChange) {
    return null;
  }
  if (spot !== undefined) {
    return heading === undefined || distance(spot) < distance(heading)
      ? { click: c.clicks.take(spot, color), to: spot }
      : null;
  }
  const eggSide = heading === undefined ? eggSideOfDyingFighter(c, color) : undefined;
  if (eggSide !== undefined && distance(eggSide) > 0 && c.game.isWalkable(eggSide) && allowed(eggSide)) {
    return { click: c.clicks.walk(eggSide) };
  }
  return null;
}

/**
 * Takes eggs of the heard call dropped by dying fighters and rangers into the bag, turning to eggs that drop closer. It
 * stops with enough eggs, once done, or when the call changes, since the old color would explode. Waits for eggs beside
 * a dying fighter, where they most likely drop. Only heads for tiles the filter allows.
 *
 * @category Picking up eggs
 */
export function* takeEggs(
  c: PlayerApi,
  wanted: number,
  done: () => boolean,
  allowed: EggTileFilter = () => true,
): ScriptSteps {
  const color = yield* hearEgg(c);
  let heading: Tile | undefined;
  let bagged = c.me.bagEggs;
  while (c.me.bagEggs < wanted && !done() && heardEgg(c) === color) {
    if (c.me.bagEggs > bagged || c.me.idle) {
      heading = undefined;
      bagged = c.me.bagEggs;
    }
    const next = nextEggClick(c, color, heading, allowed);
    if (next === null) {
      yield* c.wait();
    } else {
      heading = next.to ?? heading;
      yield* c.send(next.click);
    }
  }
}

// eggs west of this stay out of the healers' sight
const WEST_EGGS_EDGE = 23;

/** Returns whether the tile is far enough west to be out of the healers' sight, for egg searches. */
export function westOfHealerSight(spot: Tile): boolean {
  return spot.x <= WEST_EGGS_EDGE;
}

/**
 * A collector's first call by the rangers: where it waits, the eggs it takes, and when it leaves.
 *
 * @category Picking up eggs
 */
export interface WestEggs {
  /** Where the collector waits for eggs, out of the healers' sight. */
  readonly wait: Tile;
  readonly reds: number;
  /** The eggs of another color worth taking, which convert to more reds. */
  readonly others: number;
  /** Stops taking eggs, e.g. at a time once the bag holds enough. */
  readonly done: () => boolean;
}

/**
 * Takes the first call's eggs west of the healers' sight, then empties the bag.
 *
 * @category Picking up eggs
 */
export function* takeWestEggs(c: PlayerApi, { wait, reds, others, done }: WestEggs): ScriptSteps {
  if (c.me.destination === null || !sameTile(c.me.destination, wait)) {
    yield* c.send(c.clicks.walk(wait));
  }
  const wanted = (yield* hearEgg(c)) === "red-egg" ? reds : others;
  yield* takeEggs(c, wanted, done, westOfHealerSight);
  yield* c.send(c.clicks.emptyBag());
}

/**
 * Brings the eggs held to the east cannon out of the healer spawn's sight: by the converter along the west side tiles
 * when any need converting, else down the hidden run.
 *
 * @category Converting and loading
 */
export function* eggsToEastCannon(c: PlayerApi, westSide: readonly Tile[]): ScriptSteps {
  if (c.me.count("blue-egg") + c.me.count("green-egg") === 0) {
    yield* c.walkTo(HIDDEN_RUN);
    yield* c.walkTo(EAST_CANNON_APPROACH);
    return;
  }
  for (const at of [...westSide, AT_CONVERTER]) {
    yield* c.walkTo(at);
  }
  yield* convertToRed(c);
}

const EGG_ITEMS = ["red-egg", "green-egg", "blue-egg"] as const;

/**
 * Returns the eggs in the inventory, of any color.
 *
 * @category Converting and loading
 */
export function eggsHeld(c: PlayerApi): number {
  return EGG_ITEMS.reduce((sum, egg) => sum + c.me.count(egg), 0);
}

/**
 * Converts the inventory's blue and green eggs at the converter until all are red. Blue takes two rounds.
 *
 * @category Converting and loading
 */
export function* convertToRed(c: PlayerApi): ScriptSteps {
  while (c.me.count("blue-egg") + c.me.count("green-egg") > 0) {
    const before = eggsHeld(c);
    const blue = c.me.count("blue-egg");
    yield* c.send(c.clicks.convertEggs());
    yield* c.waitUntil(() => c.me.count("blue-egg") < blue || c.me.count("green-egg") === 0 || eggsHeld(c) < before);
  }
}

/** The eggs of one color a hopper holds. */
export const HOPPER_CAP = 5;

/**
 * Loads the inventory's reds into the hopper, keeping one back for a reload after the scroller's stall. With 6 or more
 * between the inventory and the hopper, the full hopper keeps one back by itself, so they all load at once. Otherwise
 * they go in one at a time.
 *
 * @category Converting and loading
 */
export function* loadRedsSavingOne(c: PlayerApi, hopper: Tile): ScriptSteps {
  const reds = c.me.count("red-egg");
  if (reds + c.game.eggsLoaded("red") > HOPPER_CAP) {
    yield* loadReds(c, hopper);
    return;
  }
  for (let left = reds; left > 1; left--) {
    yield* c.send(c.clicks.loadOneEgg(hopper, "red-egg"));
    yield* c.waitUntil(() => c.me.count("red-egg") < left);
  }
}

/**
 * Loads the inventory's reds into the hopper, if there are any.
 *
 * @category Converting and loading
 */
export function* loadReds(c: PlayerApi, hopper: Tile): ScriptSteps {
  const reds = c.me.count("red-egg");
  if (reds > 0) {
    yield* c.send(c.clicks.loadHopper(hopper));
    yield* c.waitUntil(() => c.me.count("red-egg") < reds);
  }
}
