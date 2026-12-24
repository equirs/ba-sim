import type { SceneObject } from "../commands/commands";
import type { Game } from "../game";
import type { CollisionMap } from "../map/collision-map";
import { pathToClosest } from "./pathing";
import type { Player } from "./player";
import { tile, type Tile } from "../tile";

const CARDINALS = [
  [-1, 0],
  [1, 0],
  [0, -1],
  [0, 1],
] as const;

/** An NPC or player, which can move away from a player walking to them. */
export interface Actor {
  readonly position: Tile;
  readonly previousPosition: Tile;
}

/**
 * Runs the action once the player can reach the actor, or else keeps walking to them. The path only updates when it
 * runs out, so clicking again gets to a moving actor sooner.
 */
export function reachActor(game: Game, player: Player, actor: Actor, act: () => void): void {
  if (canReach(player, actor)) {
    act();
  } else if (player.movedLastTick && isNextTo(player.position, actor.position)) {
    // arrive delay: the player has reached the true tile, but the drawn one is a tick behind
    player.arriving = true;
    player.stop();
  } else {
    walkToActor(game, player, actor);
  }
}

/** Keeps the player walking to the actor, updating the path once it runs out. */
export function walkToActor(game: Game, player: Player, actor: Actor): void {
  if (player.path.length <= 1) {
    player.follow(pathToClosest(game.map, player.position, tilesNextTo(game.map, actor.position)));
  }
}

/**
 * Returns whether the player reaches the actor. A standing player reaches the actor's tile. So a click right after the
 * actor stepped to a diagonal makes them step instead, which can body block it, and a click right after a step of their
 * own waits a tick. An action clicked earlier also lands from next to the actor's previous tile, or its tile if the
 * player was next to that a tick ago too. This holds when the actor steps away on the landing tick.
 */
export function canReach(player: Player, actor: Actor): boolean {
  if (!player.movedLastTick && isNextTo(player.position, actor.position)) {
    return true;
  }
  return (
    !player.clickedThisTick &&
    (isNextTo(player.position, actor.previousPosition) ||
      (isNextTo(player.positionLastTick, actor.position) && isNextTo(player.position, actor.position)))
  );
}

/** Returns whether the tiles share an edge. */
export function isNextTo(a: Tile, b: Tile): boolean {
  return Math.abs(a.x - b.x) + Math.abs(a.y - b.y) === 1;
}

/**
 * Returns the tiles next to an actor's tile that a player can reach them from. An actor can stand on a blocked tile
 * (e.g. an egg launcher), which no step can enter, so that check runs outward from it.
 */
export function tilesNextTo(map: CollisionMap, at: Tile): Tile[] {
  const { x, y } = at;
  const around = [tile(x - 1, y), tile(x + 1, y), tile(x, y - 1), tile(x, y + 1)];
  return around.filter((t) => {
    const open = map.isWalkable(at) ? map.canStep(t, x - t.x, y - t.y) : map.canStep(at, t.x - x, t.y - y);
    return map.isWalkable(t) && open;
  });
}

/** Returns the tiles a player can operate an object from: any it doesn't block, and those beside its edges. */
export function tilesAroundObject(map: CollisionMap, { tile: corner, width, height }: SceneObject): Tile[] {
  const covers = ({ x, y }: Tile) => x >= corner.x && y >= corner.y && x < corner.x + width && y < corner.y + height;
  const tiles: Tile[] = [];
  for (let x = corner.x; x < corner.x + width; x++) {
    for (let y = corner.y; y < corner.y + height; y++) {
      const under = tile(x, y);
      if (map.isWalkable(under)) {
        tiles.push(under);
      }
      // a step out of the object only checks the tile beside it, not whether the object blocks its own tile
      const beside = CARDINALS.filter(([dx, dy]) => !covers(tile(x + dx, y + dy)) && map.canStep(under, dx, dy));
      tiles.push(...beside.map(([dx, dy]) => tile(x + dx, y + dy)));
    }
  }
  return tiles;
}
