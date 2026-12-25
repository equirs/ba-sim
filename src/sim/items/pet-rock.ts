import type { Game } from "../game";
import type { Player } from "../player/player";
import { scrolls } from "../player/scroll-order";
import type { StallName } from "../wave/stalls";

/** The pet rock's options menu ("Select an option"), in its order. */
export const ROCK_OPTIONS = ["talk", "stroke", "feed", "fetch", "stay"] as const;
export type RockOption = (typeof ROCK_OPTIONS)[number];

/** The pet rock's chat interface: its options menu, or the line Fetch or Stay shows before its stall. */
export type RockDialog = "options" | "fetch" | "stay";

/** A pet rock chat interface the player has open, which takes clicks from the tick after it opens. */
export interface OpenRockDialog {
  readonly kind: RockDialog;
  readonly opensOn: number;
}

// the stalls the options start: Stroke at once, Fetch and Stay once their line is continued
const OPTION_STALLS: Readonly<Partial<Record<RockOption, StallName>>> = { stroke: "stroke-rock" };
const DIALOG_STALLS: Readonly<Record<Exclude<RockDialog, "options">, StallName>> = {
  fetch: "fetch-rock",
  stay: "stay-rock",
};

/** The lines Fetch and Stay show. */
export const ROCK_LINES: Readonly<Record<Exclude<RockDialog, "options">, string>> = {
  fetch: "Want to fetch the stick, rock? Of course you do...",
  stay: "Be a good rock...",
};

// stand-in messages for the options that don't stall
const OPTION_MESSAGES: Readonly<Partial<Record<RockOption, readonly string[]>>> = {
  talk: ["Your rock seems a little happier."],
  feed: ["You try and feed the rock.", "Your rock doesn't seem hungry."],
};

/**
 * Returns the player's open pet rock interface. The scroller's is their open interface, which holds the wave's checks
 * until something closes or breaks it.
 */
export function rockDialogOf(game: Game, player: Player): RockDialog | null {
  const open = scrolls(game, player) && game.schedule.interfaces.open?.kind !== "pet-rock" ? null : player.rockDialog;
  return open?.kind ?? null;
}

// the interface a click on it reaches: one the player has seen since an earlier tick
function clickedDialog(game: Game, player: Player): RockDialog | null {
  const open = rockDialogOf(game, player);
  return open !== null && player.rockDialog!.opensOn < game.ticks ? open : null;
}

/** Opens the options menu of the pet rock in the slot, as its Interact does. */
export function interactWithRock(game: Game, player: Player, slot: number): void {
  if (player.inventory.slots[slot] === "pet-rock") {
    openRockDialog(game, player, "options");
  }
}

/** Picks an option on the open options menu: Fetch and Stay show their line, and the rest close the menu. */
export function pickRockOption(game: Game, player: Player, option: RockOption): void {
  if (clickedDialog(game, player) !== "options") {
    return;
  }
  if (option === "fetch" || option === "stay") {
    openRockDialog(game, player, option);
    return;
  }
  closeRockDialog(game, player);
  (OPTION_MESSAGES[option] ?? []).forEach((text) => game.message(text, player));
}

/** Returns the stall a pet rock click starts: Stroke on the menu, or a continue on Fetch's or Stay's line. */
export function rockStall(game: Game, player: Player, click: RockClick): StallName | null {
  const open = clickedDialog(game, player);
  if (click.type === "rock-option") {
    return open === "options" ? (OPTION_STALLS[click.option] ?? null) : null;
  }
  return open === "fetch" || open === "stay" ? DIALOG_STALLS[open] : null;
}

/** Returns whether a pet rock option starts the stall. */
export function isRockStall(stall: StallName): boolean {
  return [...Object.values(OPTION_STALLS), ...Object.values(DIALOG_STALLS)].includes(stall);
}

/** A click on the pet rock's chat interface. */
export type RockClick = { readonly type: "rock-option"; readonly option: RockOption } | { readonly type: "continue" };

/** Closes the player's pet rock interface, as a click away from it does. */
export function closeRockDialog(game: Game, player: Player): void {
  if (rockDialogOf(game, player) !== null && scrolls(game, player)) {
    game.schedule.closeInterface();
  }
  player.rockDialog = null;
}

function openRockDialog(game: Game, player: Player, dialog: RockDialog): void {
  if (scrolls(game, player)) {
    game.schedule.interfaces.openPetRock();
  }
  player.rockDialog = { kind: dialog, opensOn: game.ticks };
}
