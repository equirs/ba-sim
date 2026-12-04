import type { Game } from "../../game";
import { attackPlayer } from "../../health/penance-attacks";
import { deathTick } from "../npc-death";
import { penanceStep } from "../penance-step";
import { chebyshev, sameTile } from "../../tile";
import type { CombatNpc } from "./combat-npc";
import type { CombatNpcs } from "./combat-npcs";

// logged holds on one target peak at exactly 10 ticks. Whether it counts from the spawn is untested
const RETARGET_INTERVAL = 10;
const ATTACK_INTERVAL = 4;
const FIGHTER_RANGE = 1;
// logged shots spread from 1 to 8 tiles, so this is a stand-in until moves are logged
const RANGER_RANGE = 7;

function pickTarget(game: Game, npc: CombatNpc): void {
  if ((game.ticks - npc.spawnedOn) % RETARGET_INTERVAL === 0 && game.ticks > npc.spawnedOn) {
    const { player } = game.participants[game.combatRng.nextInt(game.participants.length)]!;
    npc.aimAt(player, game.ticks);
  }
}

/** Runs one npc's turn. */
export function tickCombatNpc(game: Game, group: CombatNpcs, npc: CombatNpc): void {
  npc.previousPosition = npc.position;
  if (npc.dying) {
    return;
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
    return;
  }
  const range = npc.kind === "fighter" ? FIGHTER_RANGE : RANGER_RANGE;
  if (chebyshev(npc.position, npc.target.position) > range) {
    const next = penanceStep(game, npc.position, npc.target.position);
    if (!sameTile(next, npc.position)) {
      npc.position = next;
      npc.steppedOn = game.ticks;
    }
  } else if (game.ticks >= npc.nextAttackOn) {
    npc.attackedOn = game.ticks;
    npc.nextAttackOn = game.ticks + ATTACK_INTERVAL;
    attackPlayer(game, npc, npc.target);
  }
}
