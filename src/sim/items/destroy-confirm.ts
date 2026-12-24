import type { Game } from "../game";
import { FORCING_ITEMS, STALL_ITEMS, VIALS, type ItemKind } from "./items";
import type { Player } from "../player/player";

/** An item's destroy confirm, which the client shows in the chatbox (interface 584). */
export interface DestroyConfirm {
  readonly kind: ItemKind;
  /** The tick a confirmed item goes, or null while the player hasn't answered. */
  readonly destroysOn: number | null;
}

// items whose Destroy asks first, unlike food, which goes at once. The commorb v2 drops instead
const CONFIRMED_ITEMS: readonly ItemKind[] = [
  ...VIALS,
  ...FORCING_ITEMS,
  "locator-orb",
  ...STALL_ITEMS.filter((kind) => kind !== "commorb-v2"),
  "ba-scroll",
];

export function asksToDestroy(kind: ItemKind): boolean {
  return CONFIRMED_ITEMS.includes(kind);
}

/** Opens the confirm for the item in the slot. */
export function openDestroyConfirm(player: Player, slot: number): void {
  const kind = player.inventory.slots[slot];
  if (kind !== null && kind !== undefined && asksToDestroy(kind)) {
    player.destroyConfirm = { kind, destroysOn: null };
    // the chat shows one modal at a time
    player.launcher = null;
  }
}

/** Answers the open confirm. Yes closes it and destroys the item on the next tick. */
export function answerDestroyConfirm(game: Game, player: Player, yes: boolean): void {
  const confirm = player.destroyConfirm;
  if (confirm === null || confirm.destroysOn !== null) {
    return;
  }
  player.destroyConfirm = yes ? { ...confirm, destroysOn: game.ticks + 1 } : null;
}

/** Destroys a confirmed item once its tick comes. */
export function finishDestroy(game: Game, player: Player): void {
  const confirm = player.destroyConfirm;
  if (confirm?.destroysOn === game.ticks) {
    player.inventory.remove(confirm.kind);
    player.destroyConfirm = null;
  }
}

/** Closes a confirm the player hasn't answered, as walking or operating something does. */
export function closeDestroyConfirm(player: Player): void {
  if (player.destroyConfirm?.destroysOn === null) {
    player.destroyConfirm = null;
  }
}
