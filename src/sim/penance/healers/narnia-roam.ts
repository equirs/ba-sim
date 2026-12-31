import { blocksPenance } from "../../arena-layout";
import type { Game } from "../../game";
import type { CollisionMap } from "../../map/collision-map";
import { chebyshev, tile, type Tile } from "../../tile";
import type { Healer } from "./healer";

// how close to the farthest floor tile from the healer players a narnia destination may be
const FAR_SLACK = 3;
const STEPS = [tile(1, 0), tile(-1, 0), tile(0, 1), tile(0, -1)];

const floors = new WeakMap<CollisionMap, readonly Tile[]>();

// the arena floor penance can walk on: tiles reachable from the healer spawn, off the cannons and the horn
function penanceFloor(game: Game): readonly Tile[] {
  const known = floors.get(game.map);
  if (known !== undefined) {
    return known;
  }
  const start = game.layout.healerSpawn;
  const seen = new Set([`${start.x},${start.y}`]);
  const queue = [start];
  for (let at = queue.shift(); at !== undefined; at = queue.shift()) {
    for (const { x: dx, y: dy } of STEPS) {
      const next = tile(at.x + dx, at.y + dy);
      const key = `${next.x},${next.y}`;
      if (!seen.has(key) && game.map.canStep(at, dx, dy) && !blocksPenance(game.layout, next)) {
        seen.add(key);
        queue.push(next);
      }
    }
  }
  const floor = [...seen].map((key) => {
    const [x, y] = key.split(",").map(Number);
    return tile(x!, y!);
  });
  floors.set(game.map, floor);
  return floor;
}

/** Rolls a floor tile among the farthest from the healer players, where a worst-case healer roams. */
export function narniaDestination(game: Game, healer: Healer): Tile {
  const healers = game.participants.filter(({ role }) => role === "healer").map(({ player }) => player.position);
  const floor = penanceFloor(game);
  const distance = (at: Tile) => Math.min(...healers.map((from) => chebyshev(at, from)));
  const farthest = Math.max(...floor.map(distance));
  const far = floor.filter((at) => distance(at) >= farthest - FAR_SLACK);
  return game.rolls.narniaTile(far, healer);
}
