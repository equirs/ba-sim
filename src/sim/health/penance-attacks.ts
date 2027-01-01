import type { CombatKind, CombatNpc } from "../penance/combat-npcs/combat-npc";
import type { Game } from "../game";
import type { Player } from "../player/player";
import { chebyshev } from "../tile";
import { playerDefenceRoll } from "./defence";
import { hurtPlayer } from "./hurt-player";

interface PenanceStats {
  /** The attack level of fighters and the ranged level of rangers, by wave. */
  readonly level: readonly number[];
  readonly maxHit: readonly number[];
}

// Wave 10 reuses wave 7's.
const STATS: Readonly<Record<CombatKind, PenanceStats>> = {
  fighter: { level: [26, 28, 33, 36, 41, 50, 56, 60, 71, 56], maxHit: [4, 3, 4, 5, 5, 6, 6, 7, 8, 6] },
  ranger: { level: [23, 24, 34, 40, 45, 52, 62, 70, 78, 62], maxHit: [3, 4, 4, 5, 6, 6, 7, 8, 9, 7] },
};

/**
 * Rolls a fighter's or ranger's attack on a player against their defence, with no attack bonuses. A fighter's hit shows
 * on the tick it swings, and a ranger's arrow takes the bow's delay. The damage is capped at the player's hitpoints as
 * the attack starts, so healing before an arrow lands can save them.
 */
export function attackPlayer(game: Game, npc: CombatNpc, player: Player): void {
  const { level, maxHit } = STATS[npc.kind];
  const wave = game.options.wave - 1;
  const attackRoll = (level[wave]! + 9) * 64;
  const defenceRoll = playerDefenceRoll(game, player, npc.kind === "fighter" ? "crush" : "ranged");
  const rolled = game.rolls.penanceHit({ attackRoll, maxHit: maxHit[wave]! }, defenceRoll);
  const amount = Math.min(rolled, player.health.hitpoints);
  const distance = chebyshev(npc.position, player.position);
  const delay = npc.kind === "fighter" ? 0 : 1 + Math.floor((3 + distance) / 6);
  if (npc.kind === "ranger") {
    game.shots.push({
      kind: "arrow",
      arrow: "ranger-arrow",
      by: npc,
      from: npc.position,
      target: player,
      distance,
      tick: game.ticks,
    });
  } else {
    game.meleeAttacks.push({ by: npc, target: player, tick: game.ticks, spec: null });
  }
  const ranged = npc.kind === "ranger" ? { rangedFiredOn: game.ticks } : {};
  hurtPlayer(game, player, { amount, landsOn: game.ticks + delay, style: "damage", combat: true, ...ranged });
}
