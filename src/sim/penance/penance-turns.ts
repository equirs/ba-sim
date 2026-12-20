import type { Game } from "../game";
import { tickCombatNpc } from "./combat-npcs/combat-ai";
import { Healer } from "./healers/healer";
import { tickHealer } from "./healers/healer-ai";
import { npcsBySpawn } from "./npc-order";
import { tickRunner } from "./runners/runner-ai";

/**
 * Takes every penance's turn. Runners and healers act in index order, which logs show follows spawn order with a spawn
 * check's runner before its healer.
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
  game.healers.removeDeparted();
  game.attacks.land(game.ticks);
  for (const group of Object.values(game.combat)) {
    group.list.forEach((npc) => tickCombatNpc(game, group, npc));
    group.tickDeaths(game);
  }
  game.cannon.landBlue(game);
}
