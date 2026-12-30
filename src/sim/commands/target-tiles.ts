import {
  ATTACKER_DISPENSER,
  ATTACKER_DISPENSER_OBJECT,
  COLLECTOR_CONVERTER,
  DEFENDER_DISPENSER,
  DEFENDER_DISPENSER_OBJECT,
  HEALER_DISPENSER,
  HEALER_DISPENSER_OBJECT,
} from "../arena-layout";
import type { Game } from "../game";
import { sceneryAt } from "../map/scenery";
import type { CombatKind } from "../penance/combat-npcs/combat-npc";
import { findPath, pathToClosest } from "../player/pathing";
import { tilesAroundObject, tilesNextTo, type Actor } from "../player/reach";
import { sameTile, tile, type Tile } from "../tile";
import type { SceneObject, Target, UseOn } from "./commands";
import { castNpc } from "./spell-cast";

// a target's place in the world, which using an item on it shares with operating it
export type Placed = Target | UseOn;
type ActorTarget =
  Extract<UseOn, { kind: "healer" | "runner" | "player" | CombatKind }> | Extract<Target, { kind: "cast" }>;

/**
 * Returns the checkpoints from a tile to the closest tile the target can be operated from. An item used on something
 * out of reach walks as near as it can, e.g. to a cave across the arena's wall.
 */
export function interactionPath(game: Game, from: Tile, target: Target, lastTick = false): Tile[] {
  const goals = operableTiles(game, target, lastTick);
  const path = pathToClosest(game.map, from, goals);
  const stranded = path.length === 0 && !goals.some((goal) => sameTile(goal, from));
  return stranded && target.kind === "use" ? findPath(game.map, from, targetTile(game, target)) : path;
}

function isActorTarget(target: Placed): target is ActorTarget {
  return ["healer", "runner", "player", "fighter", "ranger", "cast"].includes(target.kind);
}

/**
 * Returns the NPC or player a use target moves with, undefined if they have left, or null for a target that stays put.
 */
export function actorOf(game: Game, on: UseOn | ActorTarget): Actor | null | undefined {
  switch (on.kind) {
    case "cast":
      return castNpc(game, on.npc);
    case "healer":
      return game.healers.living(on.id);
    case "runner":
      return game.runners.list.find((runner) => runner.id === on.id && !runner.dying);
    case "player":
      return game.participants[on.index]?.player;
    case "launcher":
      return { position: on.tile, previousPosition: on.tile };
    case "fighter":
    case "ranger":
      return game.combat[on.kind].living(on.id);
    default:
      return null;
  }
}

/** Returns the NPC or player the player is walking to use an item on, if any. */
export function interactionActor(game: Game, target: Target): Actor | null {
  if (target.kind === "healer") {
    return game.healers.living(target.id) ?? null;
  }
  return target.kind === "use" ? (actorOf(game, target.on) ?? null) : null;
}

/** Returns the tile a target stands on, which for a bigger object is its south-west corner's. */
export function targetTile(game: Game, target: Placed): Tile {
  if (isActorTarget(target)) {
    return actorOf(game, target)?.position ?? game.layout.healerSpawn;
  }
  if ("tile" in target) {
    return target.tile;
  }
  switch (target.kind) {
    case "trap":
      return game.traps[target.trap].tile;
    case "attack":
      return game.combat[target.npc].living(target.id)?.position ?? game.layout.healerSpawn;
    case "use":
      return targetTile(game, target.on);
    default:
      return machineTile(target);
  }
}

type OperatedFromBeside = Extract<Placed, { kind: "hopper" | "converter" | "attack" }>;

function isOperatedFromBeside(target: Placed): target is OperatedFromBeside {
  return ["hopper", "converter", "attack"].includes(target.kind);
}

const MACHINE_TILES = {
  dispenser: DEFENDER_DISPENSER_OBJECT,
  "healer-dispenser": HEALER_DISPENSER_OBJECT,
  "attacker-dispenser": ATTACKER_DISPENSER_OBJECT,
  converter: COLLECTOR_CONVERTER,
};

function machineTile({ kind }: { readonly kind: keyof typeof MACHINE_TILES }): Tile {
  return MACHINE_TILES[kind];
}

/** Returns the tiles the target can be operated from. */
export function operableTiles(game: Game, target: Placed, lastTick = false): Tile[] {
  if (isActorTarget(target)) {
    const actor = actorOf(game, target);
    if (actor === null || actor === undefined) {
      return [];
    }
    return tilesNextTo(game.map, lastTick ? actor.previousPosition : actor.position);
  }
  if (isOperatedFromBeside(target)) {
    return tilesNextTo(game.map, targetTile(game, target));
  }
  switch (target.kind) {
    case "object":
      return objectTiles(game, target);
    case "scenery": {
      const object = sceneryAt(game.layout.scenery, target.tile);
      return object === undefined ? [] : objectTiles(game, object);
    }
    case "use":
      return usableTiles(game, target.on, lastTick);
    case "trap": {
      const { x, y } = game.traps[target.trap].tile;
      const around = [tile(x, y), tile(x, y + 1), tile(x + 1, y), tile(x, y - 1), tile(x - 1, y)];
      return around.filter((t) => game.map.isWalkable(t));
    }
    default:
      return [standingTile(target)];
  }
}

function objectTiles(game: Game, object: SceneObject): Tile[] {
  const scenery = sceneryAt(game.layout.scenery, object.tile);
  const only = scenery?.id === object.id ? scenery.operatedFrom : undefined;
  return only === undefined ? tilesAroundObject(game.map, object) : [only];
}

// Returns the tiles an item can be used on the target from. An egg launcher is an NPC, so items work on it from any
// side, though it only opens from one.
function usableTiles(game: Game, on: UseOn, lastTick: boolean): Tile[] {
  return on.kind === "launcher" ? tilesNextTo(game.map, on.tile) : operableTiles(game, on, lastTick);
}

function standingTile(
  target: Extract<
    Placed,
    { kind: "ground-item" | "launcher" | "dispenser" | "healer-dispenser" | "attacker-dispenser" }
  >,
): Tile {
  switch (target.kind) {
    case "ground-item":
      return target.tile;
    case "launcher":
      // players can only shoot from 1 south of it, not from its open west and north sides
      return tile(target.tile.x, target.tile.y - 1);
    case "dispenser":
      return DEFENDER_DISPENSER;
    case "healer-dispenser":
      return HEALER_DISPENSER;
    case "attacker-dispenser":
      return ATTACKER_DISPENSER;
  }
}
