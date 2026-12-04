import type { CollisionMap } from "../map/collision-map";
import { sameTile, tile, type Tile } from "../tile";

// the client's BFS order: W, E, S, N, SW, SE, NW, NE
const DIRECTIONS: readonly (readonly [number, number])[] = [
  [-1, 0],
  [1, 0],
  [0, -1],
  [0, 1],
  [-1, -1],
  [1, -1],
  [-1, 1],
  [1, 1],
];

// how far around an unreachable destination the client looks for the closest reachable tile
const ALTERNATIVE_RADIUS = 10;
const MAX_ALTERNATIVE_DISTANCE = 100;

const UNVISITED = -1;

/**
 * Returns the checkpoints of the OSRS client's path from start to destination, ending at the
 * destination or the closest reachable tile to it. Returns an empty list when there is nowhere to go.
 */
export function findPath(map: CollisionMap, start: Tile, destination: Tile): Tile[] {
  const search = breadthFirst(map, start, (t) => sameTile(t, destination));
  const end = search.reached ?? closestReachable(search, destination);
  if (end === null || sameTile(end, start)) {
    return [];
  }
  return traceCheckpoints(search, start, end);
}

interface Search {
  readonly size: number;
  readonly distances: Int32Array;
  // index into DIRECTIONS of the step that reached each tile
  readonly via: Int8Array;
  readonly reached: Tile | null;
}

function breadthFirst(map: CollisionMap, start: Tile, isGoal: (t: Tile) => boolean): Search {
  const size = map.size;
  const distances = new Int32Array(size * size).fill(UNVISITED);
  const via = new Int8Array(size * size).fill(UNVISITED);
  const queue: Tile[] = [start];
  distances[start.x + start.y * size] = 0;

  for (let head = 0; head < queue.length; head++) {
    const current = queue[head]!;
    if (isGoal(current)) {
      return { size, distances, via, reached: current };
    }
    const distance = distances[current.x + current.y * size]! + 1;
    DIRECTIONS.forEach(([dx, dy], direction) => {
      const index = current.x + dx + (current.y + dy) * size;
      if (distances[index] === UNVISITED && map.canStep(current, dx, dy)) {
        distances[index] = distance;
        via[index] = direction;
        queue.push(tile(current.x + dx, current.y + dy));
      }
    });
  }
  return { size, distances, via, reached: null };
}

function closestReachable(search: Search, destination: Tile): Tile | null {
  let best: Tile | null = null;
  let bestEuclidean = Infinity;
  let bestDistance = Infinity;
  for (let x = destination.x - ALTERNATIVE_RADIUS; x <= destination.x + ALTERNATIVE_RADIUS; x++) {
    for (let y = destination.y - ALTERNATIVE_RADIUS; y <= destination.y + ALTERNATIVE_RADIUS; y++) {
      const distance = distanceAt(search, x, y);
      if (distance === UNVISITED || distance >= MAX_ALTERNATIVE_DISTANCE) {
        continue;
      }
      const euclidean = (destination.x - x) ** 2 + (destination.y - y) ** 2;
      if (euclidean < bestEuclidean || (euclidean === bestEuclidean && distance < bestDistance)) {
        best = tile(x, y);
        bestEuclidean = euclidean;
        bestDistance = distance;
      }
    }
  }
  return best;
}

function distanceAt(search: Search, x: number, y: number): number {
  if (x < 0 || y < 0 || x >= search.size || y >= search.size) {
    return UNVISITED;
  }
  return search.distances[x + y * search.size]!;
}

// walks back from the end and keeps the tiles where the direction changes
function traceCheckpoints(search: Search, start: Tile, end: Tile): Tile[] {
  const checkpoints: Tile[] = [end];
  let current = end;
  let previousDirection = search.via[end.x + end.y * search.size]!;
  while (!sameTile(current, start)) {
    const direction = search.via[current.x + current.y * search.size]!;
    if (direction !== previousDirection) {
      checkpoints.push(current);
      previousDirection = direction;
    }
    const [dx, dy] = DIRECTIONS[direction]!;
    current = tile(current.x - dx, current.y - dy);
  }
  return checkpoints.reverse();
}

/**
 * Returns the checkpoints from a tile to the first goal the client's search reaches, empty when standing on one. Goals
 * at the same distance go by search order (e.g. east before north).
 */
export function pathToClosest(map: CollisionMap, from: Tile, goals: Tile[]): Tile[] {
  const search = breadthFirst(map, from, (t) => goals.some((goal) => sameTile(goal, t)));
  const end = search.reached;
  return end === null || sameTile(end, from) ? [] : traceCheckpoints(search, from, end);
}
