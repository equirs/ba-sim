import { emptyBag } from "./cannon/egg-pickup";
import { shootEgg } from "./cannon/shoot";
import { pickStyle, takeOff, toggleSpec, wield } from "./combat/wield";
import type { Command } from "./commands";
import { tell } from "./horn-calls";
import { destroy, drop } from "./defender-actions";
import { examineText } from "./examines";
import { answerDestroyConfirm, closeDestroyConfirm } from "./destroy-confirm";
import type { Game } from "./game";
import { alch } from "./healer-actions";
import { NOTHING_INTERESTING, startInteraction } from "./interactions";
import { isForcingItem, type ItemKind } from "./items";
import { burnBones, useClawsOnVambraces } from "./jogre-bones";
import { readCertificate } from "./nuffs-certificate";
import type { Player } from "./player";
import { capeStall } from "./stall-items";
import { freezeTicks, STALLS, stallTicks, type StallName } from "./stalls";
import { EMOTE_STALL_TICKS } from "./timings";
import { tile } from "./tile";

/** Starts a stall. The player's steps are still last tick's here, which tells whether they started it while moving. */
export function applyStall(game: Game, player: Player, name: StallName, scroller: boolean): void {
  const moving = player.stepsThisTick.length > 0;
  const ticks = stallTicks(name, moving);
  if (!STALLS[name].keepsDestination) {
    player.stop();
    player.interaction = null;
  }
  player.activity = { kind: "stall", finishesOn: game.ticks + freezeTicks(name, moving) - 1 };
  if (STALLS[name].facesSouth) {
    player.requestFace(tile(player.position.x, player.position.y - 1));
  }
  // a worn cape's stall plays its Skill Cape emote
  const animation = STALLS[name].animation ?? (capeStall(player) === name ? "skillcape" : undefined);
  if (animation !== undefined) {
    player.animation = { kind: animation, tick: game.ticks };
  }
  if (scroller) {
    game.scrollerStall = name;
    game.schedule.closeInterface();
    game.schedule.stall(game.ticks, ticks);
  }
}

/** Opens the message box BA gives for a prayer click, which holds the wave when the scroller clicks, or queues it. */
export function clickPrayer(game: Game, player: Player, scroller: boolean): void {
  if (scroller) {
    game.schedule.clickPrayer(player.activity !== null);
  }
}

// the scroll's team interface isn't built
const SCROLL_TEXT = "We're in a simulation.";

/** Reads the item in the slot: a forcing item, the scroll or Nuff's certificate. The tablet stops the player, unlike the notes. */
export function readItem(game: Game, player: Player, slot: number, scroller: boolean): void {
  const item = player.inventory.slots[slot];
  if (item === "nuffs-certificate") {
    readCertificate(game, player);
    return;
  }
  if (item === "ba-scroll") {
    game.message(SCROLL_TEXT, player);
    return;
  }
  if (!item || !isForcingItem(item)) {
    return;
  }
  if (item === "stone-tablet") {
    player.stop();
    player.interaction = null;
  }
  if (scroller) {
    game.schedule.readForcingItem(item);
  }
}

/** Feels the locator orb in the slot, which splats the player for 0 in BA and closes the scroller's next interface. */
export function feelOrb(game: Game, player: Player, slot: number, scroller: boolean): void {
  if (player.inventory.slots[slot] !== "locator-orb") {
    return;
  }
  player.health.queue({ amount: 0, landsOn: game.ticks, style: "damage", fromOrb: true });
  if (scroller) {
    game.schedule.feelOrb();
  }
}

/** Applies a player's command on their turn. */
export function applyCommand(game: Game, player: Player, command: Command): void {
  if (isItemCommand(command)) {
    applyItemCommand(game, player, command);
    return;
  }
  switch (command.type) {
    case "walk":
      player.interaction = null;
      player.launcher = null;
      closeDestroyConfirm(player);
      player.walkTo(game.map, command.target);
      player.setPathSpeed(command.ctrl);
      break;
    case "interact":
      startInteraction(game, player, command.target);
      player.setPathSpeed(command.ctrl);
      break;
    case "fire":
      shootEgg(game, player, command);
      break;
    case "close-launcher":
      player.launcher = null;
      break;
    case "emote":
      // an emote clears the destination, as the stalls' emotes do (user)
      player.stop();
      player.interaction = null;
      player.stallTicks = EMOTE_STALL_TICKS;
      player.animation = { kind: "emote", tick: game.ticks };
      break;
    case "toggle-run":
      player.running = !player.running;
      break;
    case "wield":
      wield(game, player, command.slot);
      break;
    case "remove":
      takeOff(game, player, command.slot);
      break;
    case "toggle-spec":
      toggleSpec(player);
      break;
    case "attack-style":
      pickStyle(player, command.button);
      break;
  }
}

type ItemCommand = Extract<
  Command,
  { type: "drop" | "destroy" | "confirm-destroy" | "empty-bag" | "swap" | "use-item" | "alch" | "tell" | "examine" }
>;

const ITEM_COMMANDS: ReadonlySet<Command["type"]> = new Set<ItemCommand["type"]>([
  "drop",
  "destroy",
  "confirm-destroy",
  "empty-bag",
  "swap",
  "use-item",
  "alch",
  "tell",
  "examine",
]);

function isItemCommand(command: Command): command is ItemCommand {
  return ITEM_COMMANDS.has(command.type);
}

// the clicks on the inventory
function applyItemCommand(game: Game, player: Player, command: ItemCommand): void {
  switch (command.type) {
    case "drop":
      drop(game, player, command.slot);
      break;
    case "destroy":
      destroy(player, command.slot);
      break;
    case "confirm-destroy":
      answerDestroyConfirm(game, player, command.yes);
      break;
    case "empty-bag":
      emptyBag(game, player);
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
    case "tell":
      tell(game, player, command.call);
      break;
    case "examine":
      game.message(examineText(command.kind, command.name), player);
      break;
  }
}

function useItemOnItem(game: Game, player: Player, { from, to }: Extract<Command, { type: "use-item" }>): void {
  const used = player.inventory.slots[from];
  const on = player.inventory.slots[to];
  if (!used || !on) {
    return;
  }
  const pair = (a: ItemKind, b: ItemKind) => (used === a && on === b) || (used === b && on === a);
  if (pair("kebbit-claws", "black-dhide-vambraces")) {
    useClawsOnVambraces(game, player);
  } else if (pair("tinderbox", "jogre-bones")) {
    burnBones(game, player);
  } else {
    game.message(NOTHING_INTERESTING, player);
  }
}
