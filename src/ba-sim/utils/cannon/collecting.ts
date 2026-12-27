import type { CollectorApi, Command, ItemKind, PlayerApi, ScriptSteps, Tile } from "../../core/api";
import { chebyshev, sameTile, tile } from "../../core/tile";
import { AT_CONVERTER, EAST_CANNON_APPROACH, HIDDEN_RUN } from "../../tiles";
import { EGG_ITEMS, HOPPER_CAP } from "../../mechanics";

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
  /** Returns whether to look on the tile. */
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
 * Returns the tick an egg on the tile would be picked up if the player clicked it now and ran there.
 *
 * @category Picking up eggs
 */
export function pickupLandsOn(c: PlayerApi, spot: Tile): number {
  return c.game.tick + Math.ceil(chebyshev(c.me.position, spot) / 2) + 1;
}

// the tile beside the nearest dying fighter where eggs of the color most often drop
function eggSideOfDyingFighter(c: PlayerApi, color: string): Tile | undefined {
  const distance = distanceFrom(c.me.position);
  const dying = c.game.combatNpcs
    .filter((npc) => npc.kind === "fighter" && npc.dying && distance(npc.position) <= SEARCH_RADIUS)
    .sort((p, q) => distance(p.position) - distance(q.position))[0];
  const side = FIGHTER_EGG_SIDES[color]!;
  return dying === undefined ? undefined : tile(dying.position.x + side.x, dying.position.y + side.y);
}

// the next click toward an egg or a dying fighter's likeliest egg tile, or null to wait
function nextEggClick(
  c: PlayerApi,
  color: ItemKind,
  heading: Tile | undefined,
  allowed: EggTileFilter,
): { click: Command; to?: Tile } | null {
  const spot = nearestEgg(c, color, { allowed });
  const distance = distanceFrom(c.me.position);
  // an egg picked up after the call change would explode
  if (spot !== undefined && pickupLandsOn(c, spot) >= c.game.nextCallChangeTick) {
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
 * Picks up eggs of the heard call dropped by dying fighters and rangers, switching to closer eggs as they drop. Waits
 * for eggs beside a dying fighter, where they're most likely to drop. Only heads for tiles the filter allows. Stops
 * once the player has enough eggs, `done` passes, or the call changes, since eggs of the old color would explode.
 *
 * @category Picking up eggs
 */
export function* takeEggs(
  c: CollectorApi,
  wanted: number,
  done: () => boolean,
  allowed: EggTileFilter = () => true,
): ScriptSteps {
  const color = yield* c.hearCall();
  let heading: Tile | undefined;
  let bagged = c.me.bagEggs;
  while (c.me.bagEggs < wanted && !done() && c.heard === color) {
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
 * A collector's first call by the ranger spawn: where to wait, which eggs to take, and when to leave.
 *
 * @category Picking up eggs
 */
export interface WestEggs {
  /** Where the collector waits for eggs, out of the healers' sight. */
  readonly wait: Tile;
  /** How many reds to take. */
  readonly reds: number;
  /** The eggs of another color worth taking, which convert to more reds. */
  readonly others: number;
  /** Returns whether to stop taking eggs, e.g. at a set time once the bag holds enough. */
  readonly done: () => boolean;
}

/**
 * Takes the first call's eggs west of the healers' sight, then empties the bag.
 *
 * @category Picking up eggs
 */
export function* takeWestEggs(c: CollectorApi, { wait, reds, others, done }: WestEggs): ScriptSteps {
  if (c.me.destination === null || !sameTile(c.me.destination, wait)) {
    yield* c.startWalking(wait);
  }
  const wanted = (yield* c.hearCall()) === "red-egg" ? reds : others;
  yield* takeEggs(c, wanted, done, westOfHealerSight);
  yield* c.send(c.clicks.emptyBag());
}

/**
 * Takes the held eggs toward the east hopper, out of the healer spawn's sight. Goes south along the `westSide` tiles to
 * the converter if any need converting, and otherwise by `HIDDEN_RUN`.
 *
 * @category Converting and loading
 */
export function* eggsToEastCannon(c: CollectorApi, westSide: readonly Tile[]): ScriptSteps {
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
export function* convertToRed(c: CollectorApi): ScriptSteps {
  while (c.me.count("blue-egg") + c.me.count("green-egg") > 0) {
    const before = eggsHeld(c);
    const blue = c.me.count("blue-egg");
    yield* c.send(c.clicks.convertEggs());
    yield* c.waitUntil(() => c.me.count("blue-egg") < blue || c.me.count("green-egg") === 0 || eggsHeld(c) < before);
  }
}

/**
 * Loads the inventory's reds into the hopper, keeping one back to reload after the scroller's stall. With 6 or more
 * between the inventory and the hopper, they all load at once, since the full hopper leaves one behind. Otherwise, they
 * load one at a time.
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
