import type { Game } from "../game";
import type { Player } from "../player/player";

/**
 * An interface of Nuff's certificate: the front a Read shows (123), or the back a Study shows (424). Both only show
 * (user), so they never touch the scroller's interfaces.
 */
export interface NuffsInterface {
  readonly kind: "certificate" | "back";
  /** The tick it opens on. */
  readonly opensOn: number;
}

export const TURN_OVER = "You turn the certificate over and look at the back...";

// the back opens a tick after the Study (user)
const BACK_DELAY = 1;

/** Opens the certificate's front at once. */
export function readCertificate(game: Game, player: Player): void {
  player.nuffsInterface = { kind: "certificate", opensOn: game.ticks };
}

/** Turns the certificate in the slot over: the message comes at once, and the back opens a tick later. */
export function studyCertificate(game: Game, player: Player, slot: number): void {
  if (player.inventory.slots[slot] !== "nuffs-certificate") {
    return;
  }
  game.message(TURN_OVER, player);
  player.nuffsInterface = { kind: "back", opensOn: game.ticks + BACK_DELAY };
}

/** Returns the interface showing on the tick, if any. */
export function shownNuffsInterface(player: Player, tick: number): NuffsInterface["kind"] | null {
  const open = player.nuffsInterface;
  return open !== null && open.opensOn <= tick ? open.kind : null;
}

/** Closes the interface for a click. The client drops clicks while the player is busy, so those leave it open. */
export function closeNuffsInterface(player: Player): void {
  if (player.activity === null) {
    player.nuffsInterface = null;
  }
}
