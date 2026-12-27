import type { GameView, Tile } from "../../core/api";
import { tile } from "../../core/tile";
import { ZONE_SIZE } from "../../mechanics";

// the 3x3 zones around a runner's own zone, in its food search order: NE, E, SE, N, self, S, NW, W, SW
const ZONE_ORDER: readonly (readonly [number, number])[] = [
  [1, 1],
  [1, 0],
  [1, -1],
  [0, 1],
  [0, 0],
  [0, -1],
  [-1, 1],
  [-1, 0],
  [-1, -1],
];
const FOOD_KINDS: readonly string[] = ["tofu", "crackers", "worms"];

/** Returns where the food's zone comes in the food search of a runner on the tile, or -1 outside its 3x3 zones. */
export function searchOrder(runner: Tile, food: Tile): number {
  const dx = zoneOf(food.x) - zoneOf(runner.x);
  const dy = zoneOf(food.y) - zoneOf(runner.y);
  return ZONE_ORDER.findIndex(([x, y]) => x === dx && y === dy);
}

/**
 * Returns where the zone of the food on `first` comes in the food search of a runner on the tile, if the runner sees it
 * before any other food, or null. Food dropped later in that zone would come first, since a search takes the newest.
 */
export function firstFoodOrder(game: GameView, runner: Tile, first: Tile): number | null {
  const order = searchOrder(runner, first);
  if (order === -1 || !game.lineOfSight(runner, first)) {
    return null;
  }
  return ZONE_ORDER.slice(0, order).some(([dx, dy]) => seesFoodInZone(game, runner, dx, dy)) ? null : order;
}

function seesFoodInZone(game: GameView, runner: Tile, dx: number, dy: number): boolean {
  const left = (zoneOf(runner.x) + dx) * ZONE_SIZE;
  const bottom = (zoneOf(runner.y) + dy) * ZONE_SIZE;
  for (let x = left; x < left + ZONE_SIZE; x++) {
    for (let y = bottom; y < bottom + ZONE_SIZE; y++) {
      const at = tile(x, y);
      if (game.groundAt(at).some(({ kind }) => FOOD_KINDS.includes(kind)) && game.lineOfSight(runner, at)) {
        return true;
      }
    }
  }
  return false;
}

function zoneOf(n: number): number {
  return Math.floor(n / ZONE_SIZE);
}
