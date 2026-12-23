import type { CombatKind, CombatNpc } from "../penance/combat-npcs/combat-npc";
import { rollDamage, rollsHit } from "../combat/rolls";
import type { Game } from "../game";
import type { Player } from "../player/player";
import { chebyshev } from "../tile";
import { playerDefenceRoll } from "./defence";

interface PenanceStats {
  /** The attack level of fighters and the ranged level of rangers, by wave. */
  readonly level: readonly number[];
  readonly maxHit: readonly number[];
}

// from the OSRS Wiki for waves 1-9, with wave 10 reusing wave 7's. Logged hits never beat these max hits
const STATS: Readonly<Record<CombatKind, PenanceStats>> = {
  fighter: { level: [26, 28, 33, 36, 41, 50, 56, 60, 71, 56], maxHit: [4, 3, 4, 5, 5, 6, 6, 7, 8, 6] },
  ranger: { level: [23, 24, 34, 40, 45, 52, 62, 70, 78, 62], maxHit: [3, 4, 4, 5, 6, 6, 7, 8, 9, 7] },
};

/**
 * Rolls a fighter's or ranger's attack on a player against their defence, with no attack bonuses. A fighter's hit shows
 * on the tick it swings, and a ranger's arrow takes the bow's delay (logs).
 */
export function attackPlayer(game: Game, npc: CombatNpc, player: Player): void {
  const { level, maxHit } = STATS[npc.kind];
  const wave = game.options.wave - 1;
  const attackRoll = (level[wave]! + 9) * 64;
  const defenceRoll = playerDefenceRoll(game, player, npc.kind === "fighter" ? "crush" : "ranged");
  const rng = game.penanceHitRng;
  const amount = rollsHit(rng, attackRoll, defenceRoll) ? rollDamage(rng, maxHit[wave]!) : 0;
  const distance = chebyshev(npc.position, player.position);
  const delay = npc.kind === "fighter" ? 0 : 1 + Math.floor((3 + distance) / 6);
  if (npc.kind === "ranger") {
    game.shots.push({
      kind: "arrow",
      arrow: "ranger-arrow",
      from: npc.position,
      target: player,
      distance,
      tick: game.ticks,
    });
  }
  const ranged = npc.kind === "ranger" ? { rangedFiredOn: game.ticks } : {};
  player.health.queue({ amount, landsOn: game.ticks + delay, style: "damage", combat: true, ...ranged });
}
