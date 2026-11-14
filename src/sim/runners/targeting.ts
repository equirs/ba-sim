import type { Game } from "../game";
import { ZONE_SIZE, type GroundItem, type GroundItems } from "../ground-items";
import { isFood } from "../items";
import type { CollisionMap } from "../map/collision-map";
import { hasLineOfSight } from "../map/line-of-sight";
import { chebyshev, tile, type Tile } from "../tile";
import type { Runner } from "./runner";

/** How far apart a player and another player or NPC can be for the player to render it, e.g. a runner to target food. */
export const RENDER_DISTANCE = 15;

// the 3x3 zones around the runner's own zone, in search order: NE, E, SE, N, self, S, NW, W, SW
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

export function isRendered(game: Game, runner: Runner): boolean {
  return game.participants.some(({ player }) => chebyshev(player.position, runner.position) <= RENDER_DISTANCE);
}

/** Targets food if the runner is rendered and {@link chooseTarget} finds some. */
export function tryTarget(game: Game, runner: Runner): void {
  if (!isRendered(game, runner)) {
    return;
  }
  runner.searchedOn = game.ticks;
  const target = chooseTarget(game.map, game.ground, runner.position, runner.sniffDistance);
  if (target !== null) {
    runner.target = target;
    runner.destination = target.tile;
    runner.movementCount = 0;
  }
}

/**
 * Returns the food a runner at the position targets, if any food it can see is within its sniff distance. The target
 * is the first visible food in zone order, newest first within a zone, which can be farther away than the food that
 * triggered the search.
 */
export function chooseTarget(
  map: CollisionMap,
  ground: GroundItems,
  at: Tile,
  sniffDistance: number,
): GroundItem | null {
  const visible = visibleFood(map, ground, at);
  const first = visible[0];
  if (first === undefined || !visible.some((food) => chebyshev(food.tile, at) <= sniffDistance)) {
    return null;
  }
  return first;
}

function visibleFood(map: CollisionMap, ground: GroundItems, at: Tile): GroundItem[] {
  const zoneX = Math.floor(at.x / ZONE_SIZE);
  const zoneY = Math.floor(at.y / ZONE_SIZE);
  const zoneCount = map.size / ZONE_SIZE;
  return ZONE_ORDER.filter(([dx, dy]) => inRange(zoneX + dx, zoneCount) && inRange(zoneY + dy, zoneCount))
    .flatMap(([dx, dy]) => ground.inZoneOf(tile((zoneX + dx) * ZONE_SIZE, (zoneY + dy) * ZONE_SIZE)))
    .filter((item) => isFood(item.kind) && hasLineOfSight(map, at, item.tile));
}

function inRange(zone: number, count: number): boolean {
  return zone >= 0 && zone < count;
}
