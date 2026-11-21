import { applyCommand, applyStall, clickPrayer, feelOrb, readItem } from "./apply-command";
import { preach } from "./book-of-egg";
import { closeNuffsInterface, studyCertificate } from "./nuffs-certificate";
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
import { drinkPotion } from "./potions";
import { hasDiaryEmoteRoom, NO_DIARY_EMOTE_ROOM, NO_SKILLCAPE, stallOfClick } from "./stall-items";
import { blockedInCombat, type StallName } from "./stalls";

// the refusal of an emote in combat (logs); the commorb's and pet rock's are assumed the same
const IN_COMBAT = "You can't perform that emote now.";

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
  "drink",
  "study",
  "preach",
  "cape-emote",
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
// item and emote clicks that close the open interface only when they don't start a stall, which closes it itself
const CLOSES_UNLESS_STALL: ReadonlySet<Command["type"]> = new Set(["drink", "study", "preach", "cape-emote"]);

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
  const turn: Command[] = [];
  for (const command of commands) {
    // packets apply in order, so a wield clicked before a stall (e.g. a skillcape, then its emote) applies first
    const stalls = command.type === "cape-emote" || stallOfClick(player, command) !== null;
    if (player.activity === null && stalls) {
      applyWields(game, player, turn);
    }
    if (command.type !== "chat") {
      closeNuffsInterface(player);
    }
    if (readCommand(game, player, command, scroller)) {
      turn.push(command);
    }
  }
  return turn;
}

// applies the wields read so far and takes them off the turn's list
function applyWields(game: Game, player: Player, turn: Command[]): void {
  turn.filter((command) => command.type === "wield").forEach((command) => applyCommand(game, player, command));
  turn.splice(0, turn.length, ...turn.filter((command) => command.type !== "wield"));
}

// closes a free scroller's open interface for the click, and returns whether that's all the click does
function closesOnly(game: Game, player: Player, command: Command): boolean {
  const closes =
    CLOSES_INTERFACE.has(command.type) ||
    (CLOSES_UNLESS_STALL.has(command.type) && stallOfClick(player, command) === null);
  if (player.activity !== null || !closes) {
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
  // a shield's Wield stalls, so it applies at once like the other stall clicks
  const atOnce = AT_ONCE.has(command.type) || (command.type === "wield" && stallOfClick(player, command) !== null);
  if (!atOnce || command.type === "close-interface") {
    return !atOnce;
  }
  if (command.type === "chat") {
    chat(game, player, command.channel, command.text);
  } else if (command.type === "prayer") {
    clickPrayer(game, player, scroller);
  } else if (player.activity === null) {
    applyFreeClick(game, player, command, scroller);
  }
  return false;
}

// applies an at-once click of a player who isn't busy. A stall freezes the player at once, so later clicks are dropped.
function applyFreeClick(game: Game, player: Player, command: Command, scroller: boolean): void {
  const stall = stallOfClick(player, command);
  const refusal = refusalOf(game, player, command, stall);
  if (refusal !== null) {
    // refused, but the click still clears the destination (user)
    player.stop();
    player.interaction = null;
    game.message(refusal, player);
  } else if (stall !== null) {
    if (command.type === "wield") {
      applyCommand(game, player, command);
    }
    applyStall(game, player, stall, scroller);
    if (command.type === "study") {
      studyCertificate(game, player);
    }
  } else if (command.type === "drink") {
    drinkPotion(game, player, command.slot);
  } else if (command.type === "read") {
    readItem(game, player, command.slot, scroller);
  } else if (command.type === "feel") {
    feelOrb(game, player, command.slot, scroller);
  } else {
    applyCommand(game, player, command);
  }
}

// the message refusing a stall click, or null if it isn't refused
function refusalOf(game: Game, player: Player, command: Command, stall: StallName | null): string | null {
  if (stall === null) {
    return command.type === "cape-emote" ? NO_SKILLCAPE : null;
  }
  if (blockedInCombat(stall) && player.health.inCombat(game.ticks)) {
    return IN_COMBAT;
  }
  return stall === "achievement-cape" && !hasDiaryEmoteRoom(game.map, player) ? NO_DIARY_EMOTE_ROOM : null;
}

/** Takes the player's turn: their other clicks, then operating a target in range, then moving. */
export function takePlayerTurn(game: Game, player: Player, commands: readonly Command[]): void {
  player.beginTick();
  if (player.health.dead) {
    return;
  }
  tickBones(game, player);
  preach(game, player);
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
