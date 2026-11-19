import { applyCommand, applyStall, clickPrayer, feelOrb, readItem } from "./apply-command";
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
  "prayer",
  "read",
  "feel",
  "close-interface",
]);

// the clicks that close the scroller's open interface, besides reads, prayers and stalls, which open their own
const CLOSES_INTERFACE: ReadonlySet<Command["type"]> = new Set([
  "walk",
  "interact",
  "drop",
  "destroy",
  "use-item",
  "alch",
  "wield",
  "remove",
  "tell",
  "empty-bag",
  "emote",
  "feel",
  "close-interface",
]);

/**
 * Reads the player's clicks. Inventory clicks, stalls, prayers and chat apply at once, so drops land where the player
 * stands, and the rest wait for the player's turn. Chat and prayers go out even while the player is busy. A free
 * scroller's clicks close their open interface in the order they come. A dead player's clicks do nothing.
 */
export function readInput(game: Game, { player, controller, scroller }: Participant): Command[] {
  const commands = controller.takeCommands(game, player);
  if (player.health.dead) {
    return [];
  }
  finishDestroy(game, player);
  return commands.filter((command) => readCommand(game, player, command, scroller));
}

// closes a free scroller's open interface for the click, and returns whether that's all the click does
function closesOnly(game: Game, player: Player, command: Command): boolean {
  if (player.activity !== null || !CLOSES_INTERFACE.has(command.type)) {
    return false;
  }
  // a walk with an interface queued only closes the open one (RuneLite logs, 2026-11-19)
  const dismissOnly = command.type === "walk" && game.schedule.interfaces.queued.length > 0;
  game.schedule.closeInterface();
  return dismissOnly;
}

// applies a click that takes effect at once, and returns whether the click waits for the player's turn
function readCommand(game: Game, player: Player, command: Command, scroller: boolean): boolean {
  if (scroller && closesOnly(game, player, command)) {
    return false;
  }
  if (!AT_ONCE.has(command.type) || command.type === "close-interface") {
    return !AT_ONCE.has(command.type);
  }
  if (command.type === "chat") {
    chat(game, player, command.channel, command.text);
  } else if (command.type === "prayer") {
    clickPrayer(game, player, scroller);
  } else if (player.activity === null) {
    // a stall freezes the player at once, so later clicks are dropped
    if (command.type === "stall") {
      applyStall(game, player, command.stall, scroller);
    } else if (command.type === "read") {
      readItem(game, player, command.slot, scroller);
    } else if (command.type === "feel") {
      feelOrb(game, player, command.slot, scroller);
    } else {
      applyCommand(game, player, command);
    }
  }
  return false;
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
