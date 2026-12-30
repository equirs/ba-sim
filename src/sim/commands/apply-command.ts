import { record } from "../log/wave-log";
import type { Command } from "./commands";
import type { Game } from "../game";
import { castAtAfter } from "../penance/red-click-hold";
import { NOTHING_INTERESTING, startInteraction } from "./interactions";
import { isForcingItem, type ItemKind } from "../items/items";
import { burnBones, useClawsOnVambraces } from "../items/jogre-bones";
import { readCertificate } from "../items/nuffs-certificate";
import { interfacesOf } from "../player/interfaces";
import type { Player } from "../player/player";
import { capeStall, startStall } from "../items/stall-items";
import { freezeTicks, STALLS, stallTicks, type StallName } from "../wave/stalls";
import { EMOTE_STALL_TICKS } from "../timings";
import { tile } from "../tile";

/** Starts a stall. The player's steps are still last tick's here, which tells whether they started it while moving. */
export function applyStall(game: Game, player: Player, name: StallName, scroller: boolean): void {
  const moving = player.stepsThisTick.length > 0;
  const ticks = stallTicks(name, moving);
  if (!STALLS[name]?.keepsDestination) {
    player.stop();
    player.interaction = null;
  }
  player.activity = {
    kind: "stall",
    stall: name,
    startedOn: game.ticks,
    finishesOn: game.ticks + freezeTicks(name, moving) - 1,
  };
  record(game, player, `stalls with ${name.replaceAll("-", " ")} through tick ${player.activity.finishesOn}`, "stall");
  player.rockDialog = null;
  interfacesOf(game, player).close();
  startStall(game, player, name);
  if (STALLS[name]?.facesSouth) {
    player.appearance.face(tile(player.position.x, player.position.y - 1));
  }
  playStallAnimation(game, player, name, moving);
  if (scroller) {
    game.scrollerStall = name;
    game.schedule.stall(game.ticks, ticks, STALLS[name]?.opensShrinkBox);
  }
}

function playStallAnimation(game: Game, player: Player, name: StallName, moving: boolean): void {
  const animation = STALLS[name]?.animation;
  const cape = player.equipment.get("cape")?.kind;
  if (animation !== undefined) {
    player.appearance.play(animation, game.ticks);
  } else if (cape !== undefined && capeStall(player) === name) {
    // the wave stalls from the click, but the emote starts once the player stands still
    player.appearance.playCapeEmote(cape, moving ? game.ticks + 1 : game.ticks);
  }
}

/** Opens the message box BA gives for a prayer click, or queues it while the player is busy. The scroller's holds the wave. */
export function clickPrayer(game: Game, player: Player): void {
  interfacesOf(game, player).clickPrayer(player.activity !== null, game.ticks);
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

/**
 * Feels the locator orb in the slot, which splats the player for 0 in BA and closes the scroller's next interface. It
 * works once a tick.
 */
export function feelOrb(game: Game, player: Player, slot: number, scroller: boolean): void {
  if (player.inventory.slots[slot] !== "locator-orb" || player.feltOrbOn === game.ticks) {
    return;
  }
  player.feltOrbOn = game.ticks;
  player.health.queue({ amount: 0, landsOn: game.ticks, style: "damage", fromOrb: true });
  if (scroller) {
    game.schedule.feelOrb();
  }
}

/** Walks to the tile, which drops the interaction and the launcher's menu. */
export function startWalk(game: Game, player: Player, { target, ctrl }: Extract<Command, { type: "walk" }>): void {
  player.interaction = null;
  player.redClickedOn = null;
  player.launcher = null;
  player.walkTo(game.map, target);
  player.setPathSpeed(ctrl);
}

/** Walks to the target and operates it once in range. */
export function interact(game: Game, player: Player, { target, ctrl }: Extract<Command, { type: "interact" }>): void {
  startInteraction(game, player, target);
  player.redClickedOn = game.ticks;
  // the click alone interacts, even if the player clicks off before casting
  player.castAt = castAtAfter(player.castAt, target);
  player.setPathSpeed(ctrl);
}

/** Plays an emote, which clears the destination as the stalls' emotes do. */
export function emote(game: Game, player: Player): void {
  player.stop();
  player.interaction = null;
  player.stallTicks = EMOTE_STALL_TICKS;
  player.appearance.play("emote", game.ticks);
}

/** Uses one inventory item on another, which only does something for the jogre bones kit's pairs. */
export function useItemOnItem(game: Game, player: Player, { from, to }: Extract<Command, { type: "use-item" }>): void {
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
