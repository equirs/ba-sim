import { applyCommand, applyStall } from "./apply-command";
import type { Command } from "./commands";
import { finishActivity } from "./defender-actions";
import { finishDestroy } from "./destroy-confirm";
import type { Game, Participant } from "./game";
import { isLostWhileHeld, landsBeforeClicks, tryInteract } from "./interactions";
import type { Player } from "./player";

const AT_ONCE: ReadonlySet<Command["type"]> = new Set([
  "drop",
  "destroy",
  "confirm-destroy",
  "swap",
  "stall",
  "empty-bag",
]);
// equipment changes come after the player's attack, so an attack on the tick of a switch uses the gear worn before
const AFTER_ATTACK: ReadonlySet<Command["type"]> = new Set(["wield", "remove"]);

/**
 * Reads the player's clicks. Inventory clicks and stalls apply at once, so drops land where the player stands, and the
 * rest wait for the player's turn.
 */
export function readInput(game: Game, { player, controller, scroller }: Participant): Command[] {
  const commands = controller.takeCommands(game, player);
  finishDestroy(game, player);
  for (const command of commands.filter((each) => AT_ONCE.has(each.type))) {
    // a stall freezes the player at once, so later clicks are dropped
    if (player.activity === null) {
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
    // a busy player ignores everything but the run toggle
    commands
      .filter((command) => command.type === "toggle-run")
      .forEach((command) => applyCommand(game, player, command));
    if (game.ticks >= player.activity.finishesOn) {
      finishActivity(game, player);
    }
    return;
  }
  const lost = (command: Command) =>
    player.heldOn === game.ticks && command.type === "interact" && isLostWhileHeld(command.target);
  const kept = commands.filter((command) => !lost(command));
  kept.filter((command) => !AFTER_ATTACK.has(command.type)).forEach((command) => applyCommand(game, player, command));
  const stalled = player.holdForStall();
  if (!stalled) {
    tryInteract(game, player);
  }
  kept.filter((command) => AFTER_ATTACK.has(command.type)).forEach((command) => applyCommand(game, player, command));
  if (!stalled && player.heldOn !== game.ticks) {
    player.move(game.map);
  }
}
