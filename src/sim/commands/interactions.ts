import { record } from "../log/wave-log";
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
import type { Player } from "../player/player";
import { interfaceHoldsAction } from "../player/interfaces";
import { canReach, isNextTo, reachActor, walkToActor } from "../player/reach";
import { sameTile, type Tile } from "../tile";
import { HEALER_SPRING } from "../map/scenery";
import { operateScenery } from "./scenery-ops";
import { tryCast } from "./spell-cast";
import { actorOf, interactionActor, interactionPath, operableTiles, targetTile, type Placed } from "./target-tiles";

/** The client's reply to using an item on something with no use for it. */
export const NOTHING_INTERESTING = "Nothing interesting happens.";
export const FOOD_ON_RUNNER = "You can only use poison packs on the Penance Healers.";

type UseTarget = Extract<Target, { kind: "use" }>;

/**
 * Sets the player walking to the closest tile they can operate the target from, to face it once there. A click reads an
 * actor's tile before it steps this tick. Only a path of one waypoint re-aims at its new tile (see `reachActor`), so a
 * path with a turn keeps going where the actor was.
 */
export function startInteraction(game: Game, player: Player, target: Target): void {
  player.interaction = target;
  player.launcher = null;
  player.clickedThisTick = true;
  player.follow(interactionPath(game, player.position, target, true));
  player.appearance.face(targetTile(game, target));
}

/**
 * Operates the player's target if they are in range. This runs before movement, so a player who arrives picks up an
 * item on the next tick. Operating an object also waits out a tick after any movement (arrive delay), whether the
 * player walked there first or clicked the object from afar. An open interface holds the action until it closes.
 */
export function tryInteract(game: Game, player: Player): void {
  const target = player.interaction;
  if (target === null || interfaceHoldsAction(game, player)) {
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
  if (on.kind === "hopper" && isEggItem(item)) {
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

/**
 * Returns whether the player's pending action lands before the tick's clicks can replace it, which also loses any walk
 * or action clicked then. This holds after an arrive delay and for food on a healer in reach.
 */
export function landsBeforeClicks(game: Game, player: Player): boolean {
  const target = player.interaction;
  if (target === null || healsTeammate(target) || player.actionHeld) {
    return false;
  }
  const actor = interactionActor(game, target);
  return player.arriving || (actor !== null && canReach(player, actor));
}

/**
 * Returns whether the pending action is sure to land on the next tick: after an arrive delay, or food beside a healer.
 */
export function landsNextTick(game: Game, player: Player): boolean {
  const target = player.interaction;
  if (target === null || healsTeammate(target) || interfaceHoldsAction(game, player)) {
    return false;
  }
  const actor = interactionActor(game, target);
  return player.arriving || (actor !== null && isNextTo(player.position, actor.position));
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
