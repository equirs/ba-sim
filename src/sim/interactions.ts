import { DEFENDER_DISPENSER, DEFENDER_DISPENSER_OBJECT } from "./arena-layout";
import type { Target } from "./commands";
import { startRepair, stock, take } from "./defender-actions";
import type { Game } from "./game";
import type { CollisionMap } from "./map/collision-map";
import { findPath } from "./pathing";
import type { Player } from "./player";
import { chebyshev, sameTile, tile, type Tile } from "./tile";

/** Sets the player walking to the closest tile they can operate the target from, to face it once there. */
export function startInteraction(game: Game, player: Player, target: Target): void {
  player.interaction = target;
  player.follow(interactionPath(game, player.position, target));
  player.requestFace(targetTile(game, target));
}

/** Returns the checkpoints from a tile to the closest tile the target can be operated from. */
export function interactionPath(game: Game, from: Tile, target: Target): Tile[] {
  return pathToClosest(game.map, from, operableTiles(game, target));
}

/**
 * Operates the player's target if they are in range. This runs before movement, so a player who arrives picks up an
 * item on the next tick. Operating an object also waits out a tick after any movement (arrive delay), whether the
 * player walked there first or clicked the object from afar.
 */
export function tryInteract(game: Game, player: Player): void {
  const target = player.interaction;
  if (target === null) {
    return;
  }
  if (!inRange(game, player, target)) {
    if (player.destination === null) {
      player.interaction = null;
      game.message("I can't reach that!");
    }
    return;
  }
  if (target.kind !== "ground-item" && player.movedLastTick) {
    return;
  }
  player.interaction = null;
  player.stop();
  operate(game, player, target);
}

function operate(game: Game, player: Player, target: Target): void {
  switch (target.kind) {
    case "ground-item":
      take(game, player, target.tile, target.item);
      break;
    case "dispenser":
      stock(game, player);
      break;
    case "trap":
      startRepair(game, player, game.traps[target.trap]);
      break;
  }
}

function inRange(game: Game, player: Player, target: Target): boolean {
  if (target.kind !== "ground-item") {
    return operableTiles(game, target).some((t) => sameTile(t, player.position));
  }
  if (sameTile(player.position, target.tile)) {
    return true;
  }
  // a pickup that waited out an emote stall lands from an adjacent tile, which defenders use to avoid stepping on food
  const { x, y } = player.position;
  const adjacent = chebyshev(player.position, target.tile) === 1;
  return player.stalledLastTick && adjacent && game.map.canStep(player.position, target.tile.x - x, target.tile.y - y);
}

/** Returns the tile a target stands on. Every target is a single tile. */
export function targetTile(game: Game, target: Target): Tile {
  switch (target.kind) {
    case "ground-item":
      return target.tile;
    case "dispenser":
      return DEFENDER_DISPENSER_OBJECT;
    case "trap":
      return game.traps[target.trap].tile;
  }
}

function operableTiles(game: Game, target: Target): Tile[] {
  switch (target.kind) {
    case "ground-item":
      return [target.tile];
    case "dispenser":
      return [DEFENDER_DISPENSER];
    case "trap": {
      const { x, y } = game.traps[target.trap].tile;
      const around = [tile(x, y), tile(x, y + 1), tile(x + 1, y), tile(x, y - 1), tile(x - 1, y)];
      return around.filter((t) => game.map.isWalkable(t));
    }
  }
}

function pathToClosest(map: CollisionMap, from: Tile, goals: Tile[]): Tile[] {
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
