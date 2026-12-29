import type { Point } from "../../render/camera";
import type { Game } from "../../sim/game";
import type { ItemKind } from "../../sim/items/items";
import type { Player } from "../../sim/player/player";
import type { MenuOption } from "../../ui/menus/menu-options";
import { destroyConfirmOptions, drawDestroyConfirm } from "../interfaces/destroy-confirm-interface";
import { dialogBoxOptions, drawDialogBox, type DialogBox } from "../interfaces/dialog-boxes";
import { drawLauncherInterface, launcherOptions } from "../interfaces/egg-launcher-interface";
import type { GuiCanvas, Size } from "../gui-canvas";
import type { GuiFrame } from "../gui-frame";
import { scrollerInterfaceOf } from "../interfaces/main-modals";
import { drawRockOptions, rockOptionsAt } from "../interfaces/rock-options";
import { ROCK_LINES, rockDialogOf } from "../../sim/items/pet-rock";
import { NOTE_SECOND_TEXT, PRAYER_TEXT, SHRINK_TEXT, TABLET_SECOND_TEXT } from "../interfaces/scroller-interface-texts";

/** The interface the player has open over the chat, if any. */
export type ChatModal =
  | { readonly kind: "launcher"; readonly viewer: Player }
  | { readonly kind: "destroy-confirm"; readonly item: ItemKind }
  | { readonly kind: "rock-options" }
  | { readonly kind: "dialog"; readonly box: DialogBox };

export function chatModalOf(game: Game, player: Player): ChatModal | null {
  const { launcher, destroyConfirm } = player;
  if (destroyConfirm !== null && destroyConfirm.destroysOn === null) {
    return { kind: "destroy-confirm", item: destroyConfirm.kind };
  }
  if (launcher !== null) {
    return { kind: "launcher", viewer: player };
  }
  const rock = rockDialogOf(game, player);
  if (rock === "options") {
    return { kind: "rock-options" };
  }
  if (rock !== null) {
    const speaker = game.participants.find((seat) => seat.player === player)?.name ?? "";
    return { kind: "dialog", box: { text: ROCK_LINES[rock], speaker, continues: { type: "continue" } } };
  }
  const box = scrollerDialogOf(game, player);
  return box === null ? null : { kind: "dialog", box };
}

// the scroller's open message box: a prayer's, the shrink's, or a forcing item's second
function scrollerDialogOf(game: Game, player: Player): DialogBox | null {
  const open = scrollerInterfaceOf(game, player);
  if (open?.kind === "prayer") {
    return { text: PRAYER_TEXT };
  }
  if (open?.kind === "shrink") {
    return { text: SHRINK_TEXT };
  }
  if (open?.kind !== "second") {
    return null;
  }
  return open.item === "stone-tablet"
    ? { text: TABLET_SECOND_TEXT, image: "193-1-item-27513" }
    : { text: NOTE_SECOND_TEXT };
}

/** Draws the modal, with what the pointer is over lit and what was clicked for the next tick marked. */
export function drawChatModal(
  canvas: GuiCanvas,
  modal: ChatModal,
  { game, clicks }: Pick<GuiFrame, "game" | "clicks">,
  pointer: Point | null,
): void {
  if (modal.kind === "destroy-confirm") {
    drawDestroyConfirm(canvas, modal.item, pointer, clicks);
  } else if (modal.kind === "rock-options") {
    drawRockOptions(canvas, pointer, clicks);
  } else if (modal.kind === "dialog") {
    drawDialogBox(canvas, modal.box, pointer, clicks);
  } else {
    drawLauncherInterface(canvas, game, modal.viewer, pointer);
  }
}

/** Returns the modal's options under a point in the view. */
export function chatModalOptions(modal: ChatModal, game: Game, view: Size, point: Point): MenuOption[] {
  if (modal.kind === "destroy-confirm") {
    return destroyConfirmOptions(view, point);
  }
  if (modal.kind === "rock-options") {
    return rockOptionsAt(view, point);
  }
  return modal.kind === "dialog"
    ? dialogBoxOptions(view, modal.box, point)
    : launcherOptions(game, modal.viewer, view, point);
}
