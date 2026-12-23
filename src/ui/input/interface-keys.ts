import { chatModalOf } from "../../gui/chat/chat-modal";
import { mainModalOf, scrollerInterfaceOf } from "../../gui/interfaces/main-modals";
import { rockOptionKey } from "../../gui/interfaces/rock-options";
import type { Command } from "../../sim/commands/commands";
import { rockDialogOf } from "../../sim/items/pet-rock";
import type { Game } from "../../sim/game";
import type { Player } from "../../sim/player/player";
import type { Timeline } from "../../timeline";
import { isTextField } from "../dom";

/**
 * Closes the viewed player's open interface (the scroller's, a modal over the game view, the pet rock's or the PIN pad)
 * with Escape, or continues a dialog in the chatbox with Space, as the client does. The keys 1 to 5 pick the pet rock's options.
 * Holding Escape repeats, which forcing mains use to close interfaces as they open.
 */
export function bindInterfaceKeys(timeline: Timeline): void {
  window.addEventListener("keydown", (event) => {
    if (event.ctrlKey || event.altKey || isTextField(event.target)) {
      return;
    }
    const command = keyCommand(timeline, event.key);
    if (command !== null) {
      event.preventDefault();
      timeline.push(command);
    }
  });
}

function keyCommand({ game, player }: Timeline, key: string): Command | null {
  if (key === "Escape") {
    return hasOpenInterface(game, player) ? { type: "close-interface", escape: true } : null;
  }
  const modal = chatModalOf(game, player);
  if (key === " " && modal?.kind === "dialog") {
    return modal.box.continues ?? { type: "close-interface" };
  }
  const option = modal?.kind === "rock-options" ? rockOptionKey(key) : null;
  return option === null ? null : { type: "rock-option", option };
}

function hasOpenInterface(game: Game, player: Player): boolean {
  const open = scrollerInterfaceOf(game, player) ?? mainModalOf(game, player) ?? rockDialogOf(game, player);
  return open !== null || player.pinPadOpenedOn !== null;
}
