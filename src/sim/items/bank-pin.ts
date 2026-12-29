import type { Game } from "../game";
import type { Player } from "../player/player";
import type { StallName } from "../wave/stalls";

/** The digits in a bank PIN, which the client sends together once the last is clicked. */
export const PIN_LENGTH = 4;

/** The wrong PINs a main types before the wave unless set, so the next is the 3rd, the standard stall. */
export const DEFAULT_PRETYPED_WRONG_PINS = 2;

// the stall each wrong PIN in a row starts as the pad closes. The first starts none.
const WRONG_PIN_STALLS: Readonly<Record<number, StallName>> = { 2: "wrong-pin-2x", 3: "wrong-pin-3x" };

/** Opens the bank PIN pad (213), as the Bond Pouch button does. It doesn't hold the wave's checks. */
export function openPinPad(game: Game, player: Player): void {
  player.pinPadOpenedOn = game.ticks;
}

/** Opens the pad again as a wrong PIN's stall ends. The player can't move or act until it closes. */
export function reopenPinPad(game: Game, player: Player): void {
  openPinPad(game, player);
  player.heldByPinPad = true;
}

/**
 * Returns the stall a PIN entered now starts, which needs the pad shown since an earlier tick. Every PIN is wrong, since
 * the sim has none.
 */
export function pinStall(game: Game, player: Player): StallName | null {
  return takesPin(game, player) ? (WRONG_PIN_STALLS[player.wrongPins + 1] ?? null) : null;
}

/** Enters a PIN on the open pad, which closes it and counts a wrong PIN. */
export function submitPin(game: Game, player: Player): void {
  if (!takesPin(game, player)) {
    return;
  }
  player.closePinPad();
  player.wrongPins++;
}

/** Closes the pad for a click, unless it's one the pad takes. The client drops clicks while the player is busy. */
export function closePinPad(player: Player): void {
  if (player.activity === null) {
    player.closePinPad();
  }
}

function takesPin(game: Game, player: Player): boolean {
  return player.pinPadOpenedOn !== null && player.pinPadOpenedOn < game.ticks;
}
