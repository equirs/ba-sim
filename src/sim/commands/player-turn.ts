import { interfaceHoldsAction } from "../player/interfaces";
import { commandText } from "../log/command-text";
import { at, record } from "../log/wave-log";
import { applyStall } from "./apply-command";
import { preach } from "../items/book-of-egg";
import { closeNuffsInterface } from "../items/nuffs-certificate";
import { closePinPad } from "../items/bank-pin";
import { closeRockDialog, isRockStall } from "../items/pet-rock";
import { attackAfterMove } from "../combat/attack-target";
import { applyCommand, ruleOf, type Click } from "./command-rules";
import { isMove, type Command } from "./commands";
import { finishActivity } from "../items/defender-actions";
import { checkPendingFood } from "../items/healer-actions";
import { closeDestroyConfirm, finishDestroy } from "../items/destroy-confirm";
import type { Game, Participant } from "../game";
import { healAfterMove, landsBeforeClicks, tryInteract } from "./interactions";
import { tickBones } from "../items/jogre-bones";
import { notePhasing } from "../player/phasing";
import type { Activity, Player } from "../player/player";
import { standsStill } from "../player/standstill";
import {
  hasDiaryEmoteRoom,
  NO_DIARY_EMOTE_ROOM,
  NO_SKILLCAPE,
  ORB_IN_COMBAT,
  stallOfClick,
} from "../items/stall-items";
import { combatBlockTicks, type StallName } from "../wave/stalls";

const EMOTE_IN_COMBAT = "You can't perform that emote now.";

/**
 * Reads the player's clicks. Inventory clicks, stalls, prayers and chat apply at once, so drops land where the player
 * stands, and the rest wait for the player's turn. Chat and prayers go out even while the player is busy. A free
 * scroller's clicks close their open interface in the order they come. A dead player's clicks do nothing.
 */
export function readInput(game: Game, { player, controller, scroller }: Participant): Command[] {
  player.actionHeld = interfaceHoldsAction(game, player);
  const commands = controller.takeCommands(game, player);
  if (player.health.dead) {
    return [];
  }
  finishDestroy(game, player);
  const click: Click = { game, player, scroller };
  const turn: Command[] = [];
  for (const command of commands) {
    record(game, player, `clicks ${commandText(game, player, command)}`, "click");
    // packets apply in order, so a wield clicked before a stall (e.g. a skillcape, then its emote) applies first
    const stalls = isSkillCapeEmote(command) || stallOfClick(game, player, command) !== null;
    if (player.activity === null && stalls) {
      applyWields(click, turn);
    }
    closeOwnInterfaces(click, command);
    if (readCommand(click, command)) {
      turn.push(command);
    }
  }
  return turn;
}

// closes the interfaces a click closes outside the scroller's: Nuff's and the PIN pad for any click but chat or a PIN, a
// destroy confirm for a walk or action, and a teammate's open interface as the scroller's close
function closeOwnInterfaces({ player, scroller }: Click, command: Command): void {
  if (command.type === "chat") {
    return;
  }
  closeNuffsInterface(player);
  if (command.type !== "enter-pin") {
    closePinPad(player);
  }
  if (player.activity === null && isMove(command)) {
    closeDestroyConfirm(player);
  }
  if (!scroller && player.activity === null && ruleOf(command).closes !== "never") {
    player.interfaces.close();
  }
}

// applies the wields read so far and takes them off the turn's list
function applyWields(click: Click, turn: Command[]): void {
  turn.filter((command) => command.type === "wield").forEach((command) => applyCommand(click, command));
  turn.splice(0, turn.length, ...turn.filter((command) => command.type !== "wield"));
}

// closes a free scroller's open interface for the click, and returns whether that's all the click does
function closesOnly(game: Game, player: Player, command: Command): boolean {
  const { closes: rule } = ruleOf(command);
  const closes = rule === "always" || (rule === "unless-stall" && stallOfClick(game, player, command) === null);
  if (player.activity !== null || !closes) {
    return false;
  }
  // a walk with an interface queued only closes the open one
  const dismissOnly = command.type === "walk" && game.schedule.interfaces.queued.length > 0;
  game.schedule.closeInterface();
  return dismissOnly;
}

// applies a click that takes effect at once, and returns whether the click waits for the player's turn
function readCommand(click: Click, command: Command): boolean {
  const { game, player, scroller } = click;
  if (scroller && closesOnly(game, player, command)) {
    return false;
  }
  const rule = ruleOf(command);
  const atOnce = rule.atOnce || (command.type === "wield" && stallOfClick(game, player, command) !== null);
  if (!atOnce) {
    return true;
  }
  if (rule.whileBusy === true || player.activity === null) {
    applyFreeClick(click, command);
  }
  return false;
}

// applies an at-once click of a player who isn't busy. A stall freezes the player at once, so later clicks are dropped.
function applyFreeClick(click: Click, command: Command): void {
  const { game, player, scroller } = click;
  const stall = stallOfClick(game, player, command);
  const refusal = refusalOf(game, player, command, stall);
  if (refusal !== null) {
    // refused, but the click still clears the destination
    player.stop();
    player.interaction = null;
    refusal.forEach((text) => game.message(text, player));
    if (stall !== null && isRockStall(stall)) {
      closeRockDialog(game, player);
    }
  } else if (stall !== null) {
    if (ruleOf(command).appliesWithStall === true) {
      applyCommand(click, command);
    }
    applyStall(game, player, stall, scroller);
  } else {
    applyCommand(click, command);
  }
}

function isSkillCapeEmote(command: Command): boolean {
  return command.type === "emote" && command.emote === "skill-cape";
}

// the messages refusing a stall click, or null if it isn't refused
function refusalOf(game: Game, player: Player, command: Command, stall: StallName | null): readonly string[] | null {
  if (stall === null) {
    return isSkillCapeEmote(command) ? [NO_SKILLCAPE] : null;
  }
  if (player.health.inCombat(game.ticks, combatBlockTicks(stall))) {
    return combatRefusal(stall);
  }
  return stall === "achievement-cape" && !hasDiaryEmoteRoom(game.map, player) ? [NO_DIARY_EMOTE_ROOM] : null;
}

// a pet rock's options do nothing in combat, without a message
function combatRefusal(stall: StallName): readonly string[] {
  if (isRockStall(stall)) {
    return [];
  }
  return [stall === "commorb" ? ORB_IN_COMBAT : EMOTE_IN_COMBAT];
}

/** Takes the player's turn: their other clicks, then operating a target in range, then moving. */
export function takePlayerTurn(game: Game, { player, scroller }: Participant, commands: readonly Command[]): void {
  const click: Click = { game, player, scroller };
  player.beginTick();
  if (player.health.dead) {
    return;
  }
  tickBones(game, player);
  preach(game, player);
  player.spec.regenerate(game.ticks);
  const landed = landPending(game, player);
  if (player.dropsInteraction) {
    player.interaction = null;
    player.dropsInteraction = false;
  }
  player.arriving = false;
  if (player.activity !== null) {
    // a busy player ignores everything but the run toggle and examines
    commands.filter((command) => ruleOf(command).whileBusy === true).forEach((command) => applyCommand(click, command));
    continueActivity(game, player, player.activity);
    return;
  }
  // a walk or action clicked on the tick another landed is lost
  const kept = landed ? commands.filter((command) => !isMove(command)) : commands;
  kept.forEach((command) => applyCommand(click, command));
  if (player.holdForStall() || player.heldByPinPad) {
    return;
  }
  tryInteract(game, player);
  if (!landed) {
    movePlayer(game, player);
  }
  checkPendingFood(game, player);
}

// moves a player whose stall lets them walk, and finishes the activity on its last tick
function continueActivity(game: Game, player: Player, activity: Activity): void {
  if (!standsStill(game, player, game.ticks)) {
    movePlayer(game, player);
  }
  if (game.ticks >= activity.finishesOn) {
    finishActivity(game, player);
  }
}

// lands an action that comes before the tick's clicks, and returns whether one landed
function landPending(game: Game, player: Player): boolean {
  const pending = player.interaction;
  const held = player.activity !== null || player.stallTicks > 0 || player.heldByPinPad;
  if (held || !landsBeforeClicks(game, player)) {
    return false;
  }
  tryInteract(game, player);
  return player.interaction !== pending;
}

// moves the player along their path, and attacks once they step into range
function movePlayer(game: Game, player: Player): void {
  const from = player.position;
  const earlier = player.stepsThisTick.length;
  player.move(game.map);
  const steps = player.stepsThisTick.slice(earlier);
  notePhasing(game, player, from, steps);
  if (steps.length > 0) {
    record(game, player, `${steps.length > 1 ? "runs" : "walks"} to ${at(player.position)}`, "move");
    attackAfterMove(game, player);
    healAfterMove(game, player);
  }
}
