import type { Target } from "../commands";
import type { CombatNpc } from "../combat-npcs/combat-npc";
import type { Game } from "../game";
import type { WeaponKind } from "../items";
import { hasLineOfSight } from "../map/line-of-sight";
import { pathToClosest } from "../pathing";
import type { Player } from "../player";
import { tilesNextTo } from "../reach";
import { chebyshev, sameTile } from "../tile";
import { attackNpc } from "./attack";
import { tryStandInAttack } from "./stand-in-attack";
import { attackRange, isRanged, styleOf } from "./weapons";

type AttackTarget = Extract<Target, { kind: "attack" }>;

/**
 * Walks into range of the fighter or ranger and attacks it whenever the weapon is ready, until it dies. A bow needs line
 * of sight, and claws a tile beside it.
 */
export function tryAttack(game: Game, player: Player, target: AttackTarget): void {
  if (target.standIn === true) {
    tryStandInAttack(game, player, target);
    return;
  }
  const npc = game.combat[target.npc].living(target.id);
  const weapon = player.equipment.weapon;
  if (npc === undefined || weapon === null) {
    player.interaction = null;
    player.stop();
  } else if (inRange(game, player, npc, weapon)) {
    strike(game, player, npc, weapon);
  } else if (player.path.length <= 1) {
    player.follow(pathToClosest(game.map, player.position, tilesNextTo(game.map, npc.position)));
  }
}

/**
 * Attacks from the tile the player just stepped to, if it is in range. Logs show attacks on the step-in tick, after
 * both steps of a run (e.g. an msb at 6 tiles from 8 away).
 */
export function attackAfterMove(game: Game, player: Player): void {
  const target = player.interaction;
  if (target?.kind !== "attack" || target.standIn === true) {
    return;
  }
  const npc = game.combat[target.npc].living(target.id);
  const weapon = player.equipment.weapon;
  if (npc !== undefined && weapon !== null && inRange(game, player, npc, weapon)) {
    strike(game, player, npc, weapon);
  }
}

function inRange(game: Game, player: Player, npc: CombatNpc, weapon: WeaponKind): boolean {
  if (!isRanged(weapon)) {
    return tilesNextTo(game.map, npc.position).some((t) => sameTile(t, player.position));
  }
  const distance = chebyshev(player.position, npc.position);
  const range = attackRange(weapon, styleOf(weapon, player.attackStyle));
  return distance > 0 && distance <= range && hasLineOfSight(game.map, player.position, npc.position);
}

function strike(game: Game, player: Player, npc: CombatNpc, weapon: WeaponKind): void {
  player.stop();
  player.requestFace(npc.position);
  if (game.ticks >= player.attackReadyOn) {
    attackNpc(game, player, npc, weapon);
  }
}
