import {
  DEFENDER_DISPENSER,
  DEFENDER_DISPENSER_OBJECT,
  HEALER_DISPENSER,
  HEALER_DISPENSER_OBJECT,
} from "./arena-layout";
import type { Target } from "./commands";
import { startRepair, stock, take, takeFood } from "./defender-actions";
import type { Game } from "./game";
import { stockPoison, takePoison, tilesNextTo, tryFeed } from "./healer-actions";
import { pathToClosest } from "./pathing";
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
  if (target.kind === "healer") {
    tryFeed(game, player, target);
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

function operate(game: Game, player: Player, target: Exclude<Target, { kind: "healer" }>): void {
  switch (target.kind) {
    case "ground-item":
      take(game, player, target.tile, target.item);
      break;
    case "dispenser":
      if (target.take === undefined) {
        stock(game, player);
      } else {
        takeFood(game, player, target.take);
      }
      break;
    case "healer-dispenser":
      if (target.take === undefined) {
        stockPoison(game, player);
      } else {
        takePoison(game, player, target.take);
      }
      break;
    case "trap":
      startRepair(game, player, game.traps[target.trap]);
      break;
  }
}

function inRange(game: Game, player: Player, target: Exclude<Target, { kind: "healer" }>): boolean {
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
    case "healer-dispenser":
      return HEALER_DISPENSER_OBJECT;
    case "trap":
      return game.traps[target.trap].tile;
    case "healer":
      return game.healers.living(target.id)?.position ?? game.layout.healerSpawn;
  }
}

function operableTiles(game: Game, target: Target): Tile[] {
  switch (target.kind) {
    case "ground-item":
      return [target.tile];
    case "dispenser":
      return [DEFENDER_DISPENSER];
    case "healer-dispenser":
      return [HEALER_DISPENSER];
    case "healer": {
      const healer = game.healers.living(target.id);
      return healer === undefined ? [] : tilesNextTo(game.map, healer.position);
    }
    case "trap": {
      const { x, y } = game.traps[target.trap].tile;
      const around = [tile(x, y), tile(x, y + 1), tile(x + 1, y), tile(x, y - 1), tile(x - 1, y)];
      return around.filter((t) => game.map.isWalkable(t));
    }
  }
}
