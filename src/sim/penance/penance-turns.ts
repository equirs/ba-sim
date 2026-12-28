import type { Game } from "../game";
import { tickCombatNpc } from "./combat-npcs/combat-ai";
import { Healer } from "./healers/healer";
import { tickHealer } from "./healers/healer-ai";
import { npcsBySpawn } from "./npc-order";
import { turn } from "./facing";
import { tickRunner } from "./runners/runner-ai";

/**
 * Takes every penance's turn. Runners and healers act in index order, which follows spawn order with a spawn check's
 * runner before its healer.
 */
export function tickPenance(game: Game): void {
  for (const npc of npcsBySpawn(game.runners.list, game.healers.list)) {
    if (npc instanceof Healer) {
      tickHealer(game, npc);
    } else {
      tickRunner(game, npc);
    }
  }
  game.eggDrops.tickDepartures(game);
  game.runners.removeDeparted(game);
  game.healers.removeDeparted(game);
  game.attacks.land(game);
  for (const group of Object.values(game.combat)) {
    group.list.forEach((npc) => tickCombatNpc(game, group, npc));
    group.tickDeaths(game);
  }
  game.cannon.landBlue(game);
}

/** Turns the healers, fighters and rangers to face their targets, where the tick's moves left them. */
export function turnPenance({ healers, combat }: Game): void {
  for (const healer of healers.list) {
    const { target } = healer;
    turn(healer, target === null ? null : (target.kind === "player" ? target.player : target.runner).position);
  }
  for (const npc of [...combat.fighter.list, ...combat.ranger.list]) {
    turn(npc, npc.target?.position ?? null);
  }
}
