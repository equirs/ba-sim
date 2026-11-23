import type { Command, ItemKind, PlayerApi, ScriptSteps, Tile } from "../core/api";
import { tile } from "../core/tile";
import { hearEgg } from "./heard-calls";

const SEARCH_RADIUS = 8;

/** The tile beside a dying fighter where its eggs of each color most often drop, 2 times in 3 (user). */
export const FIGHTER_EGG_SIDES: Readonly<Record<string, Tile>> = {
  "red-egg": tile(1, 1),
  "green-egg": tile(0, -1),
  "blue-egg": tile(1, -1),
};

const distanceFrom =
  ({ x, y }: Tile) =>
  (spot: Tile) =>
    Math.max(Math.abs(spot.x - x), Math.abs(spot.y - y));

/** Returns the tiles within 8 of the player with an egg of the color on the ground. */
export function groundEggs(c: PlayerApi, color: string): Tile[] {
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

/** Returns whether the player may head for a tile, e.g. one out of the healer spawn's sight. */
export type EggTileFilter = (spot: Tile) => boolean;

function nearestCalledEgg(c: PlayerApi, color: string, allowed: EggTileFilter): Tile | undefined {
  const distance = distanceFrom(c.me.position);
  return groundEggs(c, color)
    .filter(allowed)
    .sort((p, q) => distance(p) - distance(q))[0];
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
  const spot = nearestCalledEgg(c, color, allowed);
  const distance = distanceFrom(c.me.position);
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
 * Takes eggs of the heard call dropped by dying fighters and rangers into the bag, turning to eggs that drop closer,
 * until the bag holds the number wanted or it's done. Waits for eggs beside a dying fighter, where they most likely drop.
 * Only heads for tiles the filter allows.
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
  while (c.me.bagEggs < wanted && !done()) {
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

const EGG_ITEMS = ["red-egg", "green-egg", "blue-egg"] as const;

/** Returns the eggs in the inventory, of any color. */
export function eggsHeld(c: PlayerApi): number {
  return EGG_ITEMS.reduce((sum, egg) => sum + c.me.count(egg), 0);
}

/** Converts the inventory's blue and green eggs at the converter until all are red. Blue takes two rounds. */
export function* convertToRed(c: PlayerApi): ScriptSteps {
  while (c.me.count("blue-egg") + c.me.count("green-egg") > 0) {
    const before = eggsHeld(c);
    const blue = c.me.count("blue-egg");
    yield* c.send(c.clicks.convertEggs());
    yield* c.waitUntil(() => c.me.count("blue-egg") < blue || c.me.count("green-egg") === 0 || eggsHeld(c) < before);
  }
}

// the reds a hopper holds
const HOPPER_REDS = 5;

/**
 * Loads the inventory's reds into the hopper, keeping one back for a reload after the scroller's stall: more than fit
 * keep their own, and 5 or fewer go in one at a time (user).
 */
export function* loadRedsSavingOne(c: PlayerApi, hopper: Tile): ScriptSteps {
  const reds = c.me.count("red-egg");
  if (reds > HOPPER_REDS) {
    yield* loadReds(c, hopper);
    return;
  }
  for (let left = reds; left > 1; left--) {
    yield* c.send(c.clicks.loadOneEgg(hopper, "red-egg"));
    yield* c.waitUntil(() => c.me.count("red-egg") < left);
  }
}

/** Loads the inventory's reds into the hopper, if there are any. */
export function* loadReds(c: PlayerApi, hopper: Tile): ScriptSteps {
  const reds = c.me.count("red-egg");
  if (reds > 0) {
    yield* c.send(c.clicks.loadHopper(hopper));
    yield* c.waitUntil(() => c.me.count("red-egg") < reds);
  }
}
