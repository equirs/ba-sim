import type { CollisionMap } from "./map/collision-map";
import { chebyshev, sameTile, tile, type Tile } from "./tile";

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
  const search = breadthFirst(map, start, destination);
  const end = search.reached ? destination : closestReachable(search, destination);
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
  readonly reached: boolean;
}

function breadthFirst(map: CollisionMap, start: Tile, destination: Tile): Search {
  const size = map.size;
  const distances = new Int32Array(size * size).fill(UNVISITED);
  const via = new Int8Array(size * size).fill(UNVISITED);
  const queue: Tile[] = [start];
  distances[start.x + start.y * size] = 0;

  for (let head = 0; head < queue.length; head++) {
    const current = queue[head]!;
    if (sameTile(current, destination)) {
      return { size, distances, via, reached: true };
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
  return { size, distances, via, reached: false };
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

/** Returns the checkpoints from a tile to whichever goal has the shortest path, empty when standing on one. */
export function pathToClosest(map: CollisionMap, from: Tile, goals: Tile[]): Tile[] {
  let best: Tile[] = [];
  let bestLength = Infinity;
  for (const goal of goals) {
    if (sameTile(goal, from)) {
      return [];
    }
    const path = findPath(map, from, goal);
    const length = pathLength(from, path);
    if (path.length > 0 && sameTile(path.at(-1)!, goal) && length < bestLength) {
      best = path;
      bestLength = length;
    }
  }
  return best;
}

function pathLength(from: Tile, checkpoints: Tile[]): number {
  let length = 0;
  let previous = from;
  for (const checkpoint of checkpoints) {
    length += chebyshev(previous, checkpoint);
    previous = checkpoint;
  }
  return length;
}
