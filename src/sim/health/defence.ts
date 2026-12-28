import type { DefenceBonuses } from "../combat/gear";
import { combatLevels } from "../combat/rolls";
import { styleOf } from "../combat/weapons";
import type { Game } from "../game";
import { boostingPotions } from "../items/potions";
import type { Player } from "../player/player";

/** The defence bonus a penance attack style rolls against. */
export type DefenceStyle = keyof DefenceBonuses;

/** Returns the player's defence roll against a penance attack, as the OSRS formula has it. */
export function playerDefenceRoll(game: Game, player: Player, style: DefenceStyle): number {
  const level = combatLevels(boostingPotions(player, game.ticks)).defence;
  return (level + stanceBonus(player) + 8) * (player.equipment.defence[style] + 64);
}

function stanceBonus(player: Player): number {
  const { weapon } = player.equipment;
  if (weapon === null) {
    return 0;
  }
  const { stance } = styleOf(weapon, player.attackStyle);
  return stance === "defensive" || stance === "longrange" ? 3 : stance === "controlled" ? 1 : 0;
}
