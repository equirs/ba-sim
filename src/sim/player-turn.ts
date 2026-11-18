import { applyCommand, applyStall } from "./apply-command";
import { chat } from "./chat";
import { attackAfterMove } from "./combat/attack-target";
import type { Command } from "./commands";
import { finishActivity } from "./defender-actions";
import { finishDestroy } from "./destroy-confirm";
import type { Game, Participant } from "./game";
import { isLostWhileHeld, landsBeforeClicks, tryInteract } from "./interactions";
import { tickBones } from "./jogre-bones";
import { notePhasing } from "./phasing";
import type { Player } from "./player";

const AT_ONCE: ReadonlySet<Command["type"]> = new Set([
  "drop",
  "destroy",
  "confirm-destroy",
  "swap",
  "stall",
  "empty-bag",
  "chat",
]);

/**
 * Reads the player's clicks. Inventory clicks, stalls and chat apply at once, so drops land where the player stands,
 * and the rest wait for the player's turn. Chat goes out even while the player is busy. A dead player's clicks do nothing.
 */
export function readInput(game: Game, { player, controller, scroller }: Participant): Command[] {
  const commands = controller.takeCommands(game, player);
  if (player.health.dead) {
    return [];
  }
  finishDestroy(game, player);
  for (const command of commands.filter((each) => AT_ONCE.has(each.type))) {
    if (command.type === "chat") {
      chat(game, player, command.channel, command.text);
    } else if (player.activity === null) {
      // a stall freezes the player at once, so later clicks are dropped
      if (command.type === "stall") {
        applyStall(game, player, command.stall, scroller);
      } else {
        applyCommand(game, player, command);
      }
    }
  }
  return commands.filter((command) => !AT_ONCE.has(command.type));
}

/** Takes the player's turn: their other clicks, then operating a target in range, then moving. */
export function takePlayerTurn(game: Game, player: Player, commands: readonly Command[]): void {
  player.beginTick();
  if (player.health.dead) {
    return;
  }
  tickBones(game, player);
  player.spec.regenerate(game.ticks);
  if (player.activity === null && player.stallTicks === 0 && landsBeforeClicks(game, player)) {
    const pending = player.interaction;
    tryInteract(game, player);
    if (player.interaction !== pending) {
      player.heldOn = game.ticks;
    }
  }
  player.arriving = false;
  if (player.activity !== null) {
    // a busy player ignores everything but the run toggle and examines
    commands
      .filter((command) => command.type === "toggle-run" || command.type === "examine")
      .forEach((command) => applyCommand(game, player, command));
    if (game.ticks >= player.activity.finishesOn) {
      finishActivity(game, player);
    }
    return;
  }
  const lost = (command: Command) =>
    player.heldOn === game.ticks && command.type === "interact" && isLostWhileHeld(command.target);
  commands.filter((command) => !lost(command)).forEach((command) => applyCommand(game, player, command));
  if (player.holdForStall()) {
    return;
  }
  tryInteract(game, player);
  if (player.heldOn !== game.ticks) {
    const from = player.position;
    const earlier = player.stepsThisTick.length;
    player.move(game.map);
    notePhasing(game, player, from, player.stepsThisTick.slice(earlier));
    if (player.stepsThisTick.length > earlier) {
      attackAfterMove(game, player);
    }
  }
}
