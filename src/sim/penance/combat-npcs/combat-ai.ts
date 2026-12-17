import type { Game } from "../../game";
import { attackPlayer } from "../../health/penance-attacks";
import { npcCanSee } from "../../map/line-of-sight";
import { BURN } from "../hits";
import { deathTick } from "../npc-death";
import { penanceStep } from "../penance-step";
import { rollRoam } from "../roam";
import { chebyshev, sameTile, type Tile } from "../../tile";
import type { CombatNpc } from "./combat-npc";
import type { CombatNpcs } from "./combat-npcs";

// logged holds on one target peak at exactly 10 ticks. Whether it counts from the spawn is untested
const RETARGET_INTERVAL = 10;
const ATTACK_INTERVAL = 4;
const FIGHTER_RANGE = 1;
// logged shots spread from 1 to 8 tiles, so this is a stand-in until moves are logged
const RANGER_RANGE = 7;

// Picks a player in sight by the healers' rule, which logged picks without a hit fit (195 of 197, 2026-12-09), so a
// player on a cannon platform is never picked. With nobody in sight it keeps its target, which the logs don't show.
function pickTarget(game: Game, npc: CombatNpc): void {
  if ((game.ticks - npc.spawnedOn) % RETARGET_INTERVAL !== 0 || game.ticks <= npc.spawnedOn) {
    return;
  }
  const seen = game.participants.filter(({ player }) => npcCanSee(game.map, npc.position, player.position));
  if (seen.length > 0) {
    npc.aimAt(seen[game.combatRng.nextInt(seen.length)]!.player, game.ticks);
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
  const range = npc.kind === "fighter" ? FIGHTER_RANGE : RANGER_RANGE;
  if (chebyshev(npc.position, npc.target.position) > range) {
    step(game, npc, npc.target.position);
  } else if (game.ticks >= npc.nextAttackOn) {
    npc.attackedOn = game.ticks;
    npc.nextAttackOn = game.ticks + ATTACK_INTERVAL;
    attackPlayer(game, npc, npc.target);
  }
}

function step(game: Game, npc: CombatNpc, to: Tile): void {
  const next = penanceStep(game, npc.position, to);
  if (!sameTile(next, npc.position)) {
    npc.position = next;
    npc.steppedOn = game.ticks;
  }
}
