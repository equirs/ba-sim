import type { Game } from "../../game";
import { attackPlayer } from "../../health/penance-attacks";
import { npcCanSee } from "../../map/line-of-sight";
import { BURN } from "../hits";
import { deathTick } from "../npc-death";
import { penanceStep } from "../penance-step";
import { rollRoam } from "../roam";
import { tilesNextTo } from "../../player/reach";
import { chebyshev, sameTile, tile, type Tile } from "../../tile";
import type { CombatNpc } from "./combat-npc";
import type { CombatNpcs } from "./combat-npcs";

// logged holds on one target peak at exactly 10 ticks. Whether it counts from the spawn is untested
const RETARGET_INTERVAL = 10;
const ATTACK_INTERVAL = 4;
// logged rangers stand at distance 6 or less and walk from 7
const RANGER_RANGE = 6;

// Picks a player in sight by the healers' rule, which logged picks without a hit fit (195 of 197, 2026-12-09), so a
// player on a cannon platform is never picked. With nobody in sight it keeps its target, which the logs don't show.
function pickTarget(game: Game, npc: CombatNpc): void {
  if ((game.ticks - npc.spawnedOn) % RETARGET_INTERVAL !== 0 || game.ticks <= npc.spawnedOn) {
    return;
  }
  const seen = game.participants.filter(({ player }) => npcCanSee(game.map, npc.position, player.position));
  if (seen.length > 0) {
    npc.target = seen[game.combatRng.nextInt(seen.length)]!.player;
  }
}

/** Runs one npc's turn. */
export function tickCombatNpc(game: Game, group: CombatNpcs, npc: CombatNpc): void {
  npc.previousPosition = npc.position;
  if (npc.dying) {
    return;
  }
  for (let burns = npc.burns.tick(game.ticks); burns > 0; burns--) {
    npc.takeHit(1, game.ticks, BURN);
  }
  if (npc.hitpoints === 0) {
    const diedOn = deathTick(npc.hits, (tick) => game.attacks.isDue(npc, tick)) ?? game.ticks;
    if (diedOn <= game.ticks) {
      group.kill(npc, diedOn);
      return;
    }
  }
  if (npc.stun.holds(game.ticks)) {
    return;
  }
  pickTarget(game, npc);
  if (npc.target === null) {
    // idle walks roll like the healers' (logs, 2026-12-16: 0.149 of fighter and 0.122 of ranger idle ticks)
    npc.destination = rollRoam(game.combatRng, npc.spawnTile) ?? npc.destination;
    step(game, npc, npc.destination);
    return;
  }
  const target = npc.target;
  if (!canAttack(game, npc, target.position)) {
    approach(game, npc, target.position);
  }
  // logs show attacks on the step-in tick (fighters 132 of 135 from distance 2, rangers 19 of 23 from 7)
  if (canAttack(game, npc, target.position) && game.ticks >= npc.nextAttackOn) {
    npc.attackedOn = game.ticks;
    npc.nextAttackOn = game.ticks + ATTACK_INTERVAL;
    attackPlayer(game, npc, target);
  }
}

// fighters melee only from a side tile, like players
function canAttack(game: Game, npc: CombatNpc, at: Tile): boolean {
  if (npc.kind === "ranger") {
    return chebyshev(npc.position, at) <= RANGER_RANGE;
  }
  return tilesNextTo(game.map, at).some((t) => sameTile(t, npc.position));
}

function approach(game: Game, npc: CombatNpc, at: Tile): void {
  const { x, y } = npc.position;
  if (npc.kind === "ranger" || chebyshev(npc.position, at) > 1) {
    step(game, npc, at);
  } else if (sameTile(npc.position, at)) {
    // a fighter under its target steps to a random side (logs: 3 west, 1 east, 4 south, 3 north)
    const sides = tilesNextTo(game.map, at);
    if (sides.length > 0) {
      step(game, npc, sides[game.combatRng.nextInt(sides.length)]!);
    }
  } else if (!step(game, npc, tile(at.x, y))) {
    // diagonal fighters step on the x axis (logs: 45 of 46)
    step(game, npc, tile(x, at.y));
  }
}

function step(game: Game, npc: CombatNpc, to: Tile): boolean {
  const next = penanceStep(game, npc.position, to);
  if (sameTile(next, npc.position)) {
    return false;
  }
  npc.position = next;
  npc.steppedOn = game.ticks;
  return true;
}
