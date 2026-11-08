import type { Point } from "../render/camera";
import type { Game } from "../sim/game";
import type { ItemKind } from "../sim/items";
import type { Player } from "../sim/player";
import type { MenuOption } from "../ui/menu-options";
import { destroyConfirmOptions, drawDestroyConfirm } from "./destroy-confirm-interface";
import { drawLauncherInterface, launcherOptions } from "./egg-launcher-interface";
import type { GuiCanvas, Size } from "./gui-canvas";

/** The interface the player has open over the chat, if any. */
export type ChatModal = { readonly kind: "launcher" } | { readonly kind: "destroy-confirm"; readonly item: ItemKind };

export function chatModalOf({ launcher, destroyConfirm }: Player): ChatModal | null {
  if (destroyConfirm !== null && destroyConfirm.destroysOn === null) {
    return { kind: "destroy-confirm", item: destroyConfirm.kind };
  }
  return launcher === null ? null : { kind: "launcher" };
}

export function drawChatModal(canvas: GuiCanvas, modal: ChatModal, game: Game, pointer: Point | null): void {
  if (modal.kind === "destroy-confirm") {
    drawDestroyConfirm(canvas, modal.item, pointer);
  } else {
    drawLauncherInterface(canvas, game, pointer);
  }
}

/** Returns the modal's options under a point in the view. */
export function chatModalOptions(modal: ChatModal, game: Game, view: Size, point: Point): MenuOption[] {
  return modal.kind === "destroy-confirm" ? destroyConfirmOptions(view, point) : launcherOptions(game, view, point);
}
