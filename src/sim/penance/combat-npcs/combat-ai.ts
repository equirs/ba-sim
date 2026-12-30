import { at, record, recordHits, subjectName } from "../../log/wave-log";
import type { Game } from "../../game";
import { attackPlayer } from "../../health/penance-attacks";
import type { Player } from "../../player/player";
import { npcCanSee } from "../../map/line-of-sight";
import { BURN } from "../hits";
import { deathTick } from "../npc-death";
import { penanceStep } from "../penance-step";
import { rollRoam } from "../roam";
import { tilesNextTo } from "../../player/reach";
import { chebyshev, sameTile, tile, type Tile } from "../../tile";
import { ATTACK_INTERVAL, type CombatNpc } from "./combat-npc";
import type { CombatNpcs } from "./combat-npcs";

// counts from the spawn
const RETARGET_INTERVAL = 10;
// rangers stand at distance 6 or less and walk from 7
const RANGER_RANGE = 6;

// Picks a player in sight by the healers' rule. With nobody in sight it keeps chasing its target.
function pickTarget(game: Game, npc: CombatNpc): void {
  if ((game.ticks - npc.spawnedOn) % RETARGET_INTERVAL !== 0 || game.ticks <= npc.spawnedOn) {
    return;
  }
  const seen = game.participants.filter(({ player }) => npcCanSee(game.map, npc.position, player.position));
  if (seen.length > 0) {
    npc.target = seen[game.combatRng.nextInt(seen.length)]!.player;
    record(game, npc, `targets ${subjectName(game, npc.target)}`, "target");
  }
}

/** Runs one npc's turn. */
export function tickCombatNpc(game: Game, group: CombatNpcs, npc: CombatNpc): void {
  npc.previousPosition = npc.position;
  if (npc.dying) {
    return;
  }
  takeBurns(game, npc);
  if (npc.hitpoints === 0) {
    const diedOn = deathTick(npc.hits, (tick) => game.attacks.isDue(npc, tick)) ?? game.ticks;
    if (diedOn <= game.ticks) {
      group.kill(npc, diedOn);
      record(game, npc, "dies", "life");
      return;
    }
  }
  if (npc.regenerate(game.ticks)) {
    record(game, npc, "regenerates 1 HP", "combat");
  }
  if (npc.stun.holds(game.ticks)) {
    return;
  }
  pickTarget(game, npc);
  if (npc.target === null) {
    // idle walks roll like the healers'
    npc.destination = rollRoam(game.combatRng, npc.spawnTile) ?? npc.destination;
    step(game, npc, npc.destination);
    return;
  }
  npc.destination = npc.target.position;
  fight(game, npc, npc.target);
}

function fight(game: Game, npc: CombatNpc, target: Player): void {
  if (npc.kind === "fighter" && sameTile(npc.position, target.position)) {
    // it only attacks from the next tick
    stepOffTarget(game, npc, target.position);
    return;
  }
  if (!canAttack(game, npc, target.position)) {
    approach(game, npc, target.position);
  }
  // attacks land on the step-in tick
  if (canAttack(game, npc, target.position) && game.ticks >= npc.nextAttackOn) {
    npc.attackedOn = game.ticks;
    npc.nextAttackOn = game.ticks + ATTACK_INTERVAL;
    record(game, npc, `attacks ${subjectName(game, target)}`, "combat");
    attackPlayer(game, npc, target);
  }
}

function takeBurns(game: Game, npc: CombatNpc): void {
  for (let burns = npc.burns.tick(game.ticks); burns > 0; burns--) {
    npc.takeHit(1, game.ticks, BURN);
    recordHits(game, npc);
  }
}

// fighters melee only from a side tile, like players
function canAttack(game: Game, npc: CombatNpc, target: Tile): boolean {
  if (npc.kind === "ranger") {
    return chebyshev(npc.position, target) <= RANGER_RANGE && npcCanSee(game.map, npc.position, target);
  }
  return tilesNextTo(game.map, target).some((t) => sameTile(t, npc.position));
}

function approach(game: Game, npc: CombatNpc, target: Tile): void {
  const { x, y } = npc.position;
  if (npc.kind === "ranger" || chebyshev(npc.position, target) > 1) {
    step(game, npc, target);
  } else if (!step(game, npc, tile(target.x, y))) {
    // diagonal fighters step on the x axis
    step(game, npc, tile(x, target.y));
  }
}

// steps to a random side
function stepOffTarget(game: Game, npc: CombatNpc, target: Tile): void {
  const sides = tilesNextTo(game.map, target);
  if (sides.length > 0) {
    step(game, npc, sides[game.combatRng.nextInt(sides.length)]!);
  }
}

function step(game: Game, npc: CombatNpc, to: Tile): boolean {
  const next = penanceStep(game, npc.position, to);
  if (sameTile(next, npc.position)) {
    return false;
  }
  npc.position = next;
  npc.steppedOn = game.ticks;
  game.zoneEntries.update([npc], game.ticks);
  record(game, npc, `moves to ${at(next)}`, "move");
  return true;
}
