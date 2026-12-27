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
  const search = breadthFirst(map, start, [destination]);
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

// what the searches on a map share. New arrays for each search would be the sim's biggest cost.
interface Workspace {
  // a bit per direction for each tile, set when the map allows that step
  readonly steps: Uint8Array;
  readonly distances: Int32Array;
  readonly via: Int8Array;
  readonly queue: Int32Array;
  // how many tiles the last search queued, whose distances the next one clears
  queued: number;
}

/**
 * Searches from the start until it reaches a goal. The result holds only until the next search on the map, which reuses
 * its arrays. Tiles are indexes into the map (x + y * size), as a search visits thousands of them.
 */
function breadthFirst(map: CollisionMap, start: Tile, goals: readonly Tile[]): Search {
  const size = map.size;
  const workspace = clearedWorkspace(map);
  const { steps, distances, via, queue } = workspace;
  const goalIndexes = goals.filter(({ x, y }) => inMap(size, x, y)).map(({ x, y }) => x + y * size);
  const offsets = DIRECTIONS.map(([dx, dy]) => dx + dy * size);
  queue[0] = start.x + start.y * size;
  distances[queue[0]] = 0;

  let tail = 1;
  let reached: Tile | null = null;
  for (let head = 0; head < tail && reached === null; head++) {
    const current = queue[head]!;
    if (goalIndexes.includes(current)) {
      reached = tile(current % size, Math.trunc(current / size));
      continue;
    }
    const distance = distances[current]! + 1;
    for (let direction = 0; direction < offsets.length; direction++) {
      const next = current + offsets[direction]!;
      if ((steps[current]! & (1 << direction)) !== 0 && distances[next] === UNVISITED) {
        distances[next] = distance;
        via[next] = direction;
        queue[tail++] = next;
      }
    }
  }
  workspace.queued = tail;
  return { size, distances, via, reached };
}

const workspaces = new WeakMap<CollisionMap, Workspace>();

function clearedWorkspace(map: CollisionMap): Workspace {
  let workspace = workspaces.get(map);
  if (workspace === undefined) {
    const tiles = map.size * map.size;
    workspace = {
      steps: openSteps(map),
      distances: new Int32Array(tiles).fill(UNVISITED),
      via: new Int8Array(tiles),
      queue: new Int32Array(tiles),
      queued: 0,
    };
    workspaces.set(map, workspace);
  }
  for (let i = 0; i < workspace.queued; i++) {
    workspace.distances[workspace.queue[i]!] = UNVISITED;
  }
  return workspace;
}

function openSteps(map: CollisionMap): Uint8Array {
  const { size } = map;
  return Uint8Array.from({ length: size * size }, (_, index) => {
    const from = tile(index % size, Math.trunc(index / size));
    return DIRECTIONS.reduce((bits, [dx, dy], direction) => bits | (map.canStep(from, dx, dy) ? 1 << direction : 0), 0);
  });
}

function inMap(size: number, x: number, y: number): boolean {
  return x >= 0 && y >= 0 && x < size && y < size;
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
  if (!inMap(search.size, x, y)) {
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
  const search = breadthFirst(map, from, goals);
  const end = search.reached;
  return end === null || sameTile(end, from) ? [] : traceCheckpoints(search, from, end);
}
