import type { Game } from "../game";
import { tickCombatNpc } from "./combat-npcs/combat-ai";
import { Healer } from "./healers/healer";
import { tickHealer } from "./healers/healer-ai";
import { byIndex } from "./npc-indices";
import { penanceOf, type Penance } from "./penance";
import { turn } from "./facing";
import { recordStep } from "./trail";
import { Runner } from "./runners/runner";
import { tickRunner } from "./runners/runner-ai";

/** Takes every penance's turn, in index order whatever its kind. */
export function tickPenance(game: Game): void {
  game.attacks.land(game);
  const npcs = byIndex(penanceOf(game));
  npcs.forEach((npc) => {
    takeTurn(game, npc);
    recordStep(npc, game.ticks);
  });
  game.zoneEntries.update(npcs, game.ticks);
  game.eggDrops.tickDepartures(game);
  game.runners.removeDeparted(game);
  game.healers.removeDeparted(game);
  game.cannon.landBlue(game);
}

function takeTurn(game: Game, npc: Penance): void {
  if (npc instanceof Runner) {
    tickRunner(game, npc);
  } else if (npc instanceof Healer) {
    tickHealer(game, npc);
  } else {
    tickCombatNpc(game, npc);
  }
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
