import { record } from "../log/wave-log";
import {
  ATTACKER_DISPENSER,
  ATTACKER_DISPENSER_OBJECT,
  COLLECTOR_CONVERTER,
  DEFENDER_DISPENSER,
  DEFENDER_DISPENSER_OBJECT,
  HEALER_DISPENSER,
  HEALER_DISPENSER_OBJECT,
} from "../arena-layout";
import type { CombatKind } from "../penance/combat-npcs/combat-npc";
import type { Target, UseOn } from "./commands";
import { startConverting } from "../cannon/converter";
import { tryAttack } from "../combat/attack-target";
import { isEggItem, loadHopper, loadOneEgg } from "../cannon/shoot";
import { startRepair, take } from "../items/defender-actions";
import type { Game } from "../game";
import { tryFeed } from "../items/healer-actions";
import { operateMachine } from "./item-machines";
import { healWithVial, startSpring } from "../items/healing-vial";
import { isPoisonFood, isVial, type ItemKind } from "../items/items";
import { findPath, pathToClosest } from "../player/pathing";
import type { Player } from "../player/player";
import { canReach, isNextTo, reachActor, tilesAroundObject, tilesNextTo, walkToActor, type Actor } from "../player/reach";
import { sameTile, tile, type Tile } from "../tile";
import { closeDestroyConfirm } from "../items/destroy-confirm";
import { HEALER_SPRING, sceneryAt } from "../map/scenery";
import { operateScenery } from "./scenery-ops";
import { castNpc, tryCast } from "./spell-cast";

/** The client's reply to using an item on something with no use for it. */
export const NOTHING_INTERESTING = "Nothing interesting happens.";
export const FOOD_ON_RUNNER = "You can only use poison packs on the Penance Healers.";

// a target's place in the world, which using an item on it shares with operating it
type Placed = Target | UseOn;
type UseTarget = Extract<Target, { kind: "use" }>;
type ActorTarget =
  | Extract<UseOn, { kind: "healer" | "runner" | "player" | "egg-launcher" | CombatKind }>
  | Extract<Target, { kind: "cast" }>;

/**
 * Sets the player walking to the closest tile they can operate the target from, to face it once there. A click reads an
 * actor's tile before it steps this tick. Only a path of one waypoint re-aims at its new tile (see `reachActor`), so a
 * path with a turn keeps going where the actor was.
 */
export function startInteraction(game: Game, player: Player, target: Target): void {
  player.interaction = target;
  player.launcher = null;
  closeDestroyConfirm(player);
  player.clickedThisTick = true;
  player.follow(interactionPath(game, player.position, target, true));
  player.appearance.face(targetTile(game, target));
}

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
  if (target.kind === "attack") {
    tryAttack(game, player, target);
  } else if (target.kind === "cast") {
    tryCast(game, player, target);
  } else if (target.kind === "use") {
    tryUse(game, player, target);
  } else if (readyToOperate(game, player, target)) {
    player.interaction = null;
    player.stop();
    operate(game, player, target);
  }
}

// walks to a moving target or operates a still one, and gives up if the item or the target is gone
function tryUse(game: Game, player: Player, { item, on }: UseTarget): void {
  const actor = actorOf(game, on);
  const gone =
    on.kind === "ground-item" && !game.ground.seenAt(on.tile, player, game.ticks).some(({ kind }) => kind === on.item);
  if (player.inventory.count(item) === 0 || actor === undefined || gone) {
    player.interaction = null;
    player.stop();
  } else if (actor !== null) {
    if (!healsTeammate(player.interaction)) {
      reachActor(game, player, actor, () => useOnActor(game, player, item, on));
    } else if (isNextTo(player.position, actor.position)) {
      useOnActor(game, player, item, on);
    } else {
      walkToActor(game, player, actor);
    }
  } else if (readyToOperate(game, player, on)) {
    useOnObject(game, player, item, on);
  }
}

/** Uses a vial on a teammate the player's move brought them next to, which has no arrive delay. */
export function healAfterMove(game: Game, player: Player): void {
  const target = player.interaction;
  const actor = healsTeammate(target) ? interactionActor(game, target) : null;
  if (actor !== null && isNextTo(player.position, actor.position)) {
    tryInteract(game, player);
  }
}

function healsTeammate(target: Target | null): target is UseTarget {
  return target?.kind === "use" && target.on.kind === "player" && isVial(target.item);
}

// a vial heals a teammate; anything else does nothing
function useOnActor(game: Game, player: Player, item: ItemKind, on: UseOn): void {
  const target = on.kind === "player" ? game.participants[on.index]?.player : undefined;
  if (target !== undefined && isVial(item)) {
    player.interaction = null;
    player.stop();
    healWithVial(game, player, item, target);
  } else {
    finishUse(game, player, useReply(item, on));
  }
}

// an egg used on the hopper loads just that egg, and a vial fills at the spring; anything else does nothing
function useOnObject(game: Game, player: Player, item: ItemKind, on: UseOn): void {
  if (on.kind === "egg-hopper" && isEggItem(item)) {
    player.interaction = null;
    player.stop();
    loadOneEgg(game, player, item);
  } else if (on.kind === "object" && on.name === HEALER_SPRING && isVial(item)) {
    player.interaction = null;
    player.stop();
    startSpring(game, player, "use-vial");
  } else {
    finishUse(game, player, NOTHING_INTERESTING);
  }
}

function useReply(item: ItemKind, on: UseOn): string {
  return isPoisonFood(item) && on.kind === "runner" ? FOOD_ON_RUNNER : NOTHING_INTERESTING;
}

function finishUse(game: Game, player: Player, reply: string): void {
  player.interaction = null;
  player.stop();
  game.message(reply, player);
}

function isActorTarget(target: Placed): target is ActorTarget {
  return ["healer", "runner", "player", "egg-launcher", "fighter", "ranger", "cast"].includes(target.kind);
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
    case "egg-launcher":
      return { position: on.tile, previousPosition: on.tile };
    case "fighter":
    case "ranger":
      return game.combat[on.kind].living(on.id);
    default:
      return null;
  }
}

/**
 * Returns whether the player's pending action lands before the tick's clicks can replace it, which also loses any walk
 * or action clicked then. This holds after an arrive delay and for food on a healer in reach.
 */
export function landsBeforeClicks(game: Game, player: Player): boolean {
  const target = player.interaction;
  if (target === null || healsTeammate(target)) {
    return false;
  }
  const actor = interactionActor(game, target);
  return player.arriving || (actor !== null && canReach(player, actor));
}

/** Returns the NPC or player the player is walking to use an item on, if any. */
export function interactionActor(game: Game, target: Target): Actor | null {
  if (target.kind === "healer") {
    return game.healers.living(target.id) ?? null;
  }
  return target.kind === "use" ? (actorOf(game, target.on) ?? null) : null;
}

// returns whether the player can operate the target this tick, once in range and past the arrive delay
function readyToOperate(game: Game, player: Player, target: Placed): boolean {
  if (!inRange(game, player, target)) {
    // a pickup after an emote stall from anywhere but beside the item doesn't walk on
    const stalledPickup = target.kind === "ground-item" && player.stalledLastTick;
    if (stalledPickup) {
      player.stop();
    }
    if (stalledPickup || player.destination === null) {
      player.interaction = null;
      game.message("I can't reach that!", player);
    }
    return false;
  }
  // a hopper load lands the tick after arrival, as a pickup does
  if (target.kind !== "ground-item" && target.kind !== "hopper" && player.movedLastTick) {
    player.arriving = true;
    return false;
  }
  return true;
}

function operate(game: Game, player: Player, target: Exclude<Target, { kind: "healer" | "use" }>): void {
  switch (target.kind) {
    case "ground-item":
      take(game, player, target.tile, target.item);
      break;
    case "dispenser":
    case "healer-dispenser":
    case "attacker-dispenser":
      operateMachine(game, player, target);
      break;
    case "trap":
      startRepair(game, player, game.traps[target.trap]);
      break;
    case "launcher":
      player.launcher = target.tile;
      record(game, player, "opens the egg launcher", "item");
      break;
    case "hopper":
      loadHopper(game, player);
      break;
    case "converter":
      startConverting(game, player);
      break;
    case "scenery":
      operateScenery(game, player, target);
      break;
  }
}

function inRange(game: Game, player: Player, target: Placed): boolean {
  if (target.kind !== "ground-item") {
    return operableTiles(game, target).some((t) => sameTile(t, player.position));
  }
  if (sameTile(player.position, target.tile)) {
    return true;
  }
  // a pickup that waited out an emote stall lands from a tile beside the item, not diagonal to it, which defenders use
  // to avoid stepping on food
  return player.stalledLastTick && besideItem(game, player, target.tile);
}

function besideItem(game: Game, player: Player, item: Tile): boolean {
  const { x, y } = player.position;
  const beside = Math.abs(item.x - x) + Math.abs(item.y - y) === 1;
  return beside && game.map.canStep(player.position, item.x - x, item.y - y);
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

type OperatedFromBeside = Extract<Placed, { kind: "hopper" | "egg-hopper" | "converter" | "attack" }>;

function isOperatedFromBeside(target: Placed): target is OperatedFromBeside {
  return ["hopper", "egg-hopper", "converter", "attack"].includes(target.kind);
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

function operableTiles(game: Game, target: Placed, lastTick = false): Tile[] {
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
      return tilesAroundObject(game.map, target);
    case "scenery": {
      const object = sceneryAt(game.layout.scenery, target.tile);
      return object === undefined ? [] : tilesAroundObject(game.map, object);
    }
    case "use":
      return operableTiles(game, target.on, lastTick);
    case "trap": {
      const { x, y } = game.traps[target.trap].tile;
      const around = [tile(x, y), tile(x, y + 1), tile(x + 1, y), tile(x, y - 1), tile(x - 1, y)];
      return around.filter((t) => game.map.isWalkable(t));
    }
    default:
      return [standingTile(target)];
  }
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
