import { shootEgg } from "./cannon/shoot";
import type { Command } from "./commands";
import { destroy, drop } from "./defender-actions";
import type { Game } from "./game";
import { alch } from "./healer-actions";
import { NOTHING_INTERESTING, startInteraction } from "./interactions";
import type { Player } from "./player";
import { EMOTE_STALL_TICKS } from "./timings";

/** Applies a player's command on their turn. */
export function applyCommand(game: Game, player: Player, command: Command): void {
  switch (command.type) {
    case "walk":
      player.interaction = null;
      player.launcher = null;
      player.walkTo(game.map, command.target);
      break;
    case "interact":
      startInteraction(game, player, command.target);
      break;
    case "drop":
      drop(game, player, command.slot);
      break;
    case "destroy":
      destroy(player, command.slot);
      break;
    case "swap":
      player.inventory.swap(command.from, command.to);
      break;
    case "use-item":
      useItemOnItem(game, player, command);
      break;
    case "alch":
      alch(game, player, command);
      break;
    case "fire":
      shootEgg(game, player, command);
      break;
    case "emote":
      player.stallTicks = EMOTE_STALL_TICKS;
      player.animation = { kind: "emote", tick: game.ticks };
      break;
    case "toggle-run":
      player.running = !player.running;
      break;
  }
}

function useItemOnItem(game: Game, player: Player, { from, to }: Extract<Command, { type: "use-item" }>): void {
  if (player.inventory.slots[from] && player.inventory.slots[to]) {
    game.message(NOTHING_INTERESTING, player);
  }
}
