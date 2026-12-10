import type { DefenceBonuses } from "../combat/gear";
import { combatLevels } from "../combat/rolls";
import { styleOf } from "../combat/weapons";
import type { Game } from "../game";
import { boostingPotions } from "../items/potions";
import type { Player } from "../player/player";

/** The defence bonus a penance attack style rolls against. */
export type DefenceStyle = keyof DefenceBonuses;

// the sim dresses only attackers, so other roles get a stand-in bonus fit to logged hit rates on collectors and healers
const ASSUMED_BONUS = 10;

/** Returns the player's defence roll against a penance attack, as the OSRS formula has it. */
export function playerDefenceRoll(game: Game, player: Player, style: DefenceStyle): number {
  const attacker = game.roleOf(player) === "attacker";
  const level = combatLevels(boostingPotions(player, game.ticks)).defence;
  const bonus = attacker ? player.equipment.defence[style] : ASSUMED_BONUS;
  return (level + stanceBonus(player) + 8) * (bonus + 64);
}

function stanceBonus(player: Player): number {
  const { weapon } = player.equipment;
  if (weapon === null) {
    return 0;
  }
  const { stance } = styleOf(weapon, player.attackStyle);
  return stance === "defensive" || stance === "longrange" ? 3 : stance === "controlled" ? 1 : 0;
}
