import type { Point } from "../../render/camera";
import { SEAT_ROLES } from "../../sim/player/scroll-order";
import { itemOptions, type MenuSwaps } from "../../ui/menus/item-options";
import type { MenuOption } from "../../ui/menus/menu-options";
import { chatModalOf, chatModalOptions } from "../chat/chat-modal";
import { CHAT_MODAL_SIZE, chatModalOrigin } from "../chat/chatbox";
import type { Size } from "../gui-canvas";
import type { InterfaceClick, ReplayClick } from "../gui-frame";
import { middleOf, type ReplayScene, type ReplaySurface } from "./replay-steps";
import { slotCenter, TAB_CONTENT_SIZE } from "../tabs/side-panel";
import type { SidePanelLayout, SideTab } from "../tabs/side-panel-layout";

/** The interface as it lays out this frame, which places replayed clicks. */
export interface ReplayLayout {
  readonly panel: SidePanelLayout;
  readonly view: Size;
  covers(point: Point): boolean;
  tabOptionsAt(tab: Exclude<SideTab, "inventory">, point: Point, click: InterfaceClick): MenuOption[];
  /** The menu swaps, which order an item's options. */
  readonly swaps: MenuSwaps;
}

/** Returns where the player's replayed clicks land, and the options they would see there. */
export function replaySurface(scene: ReplayScene, click: ReplayClick, layout: ReplayLayout): ReplaySurface {
  const { panel, view } = layout;
  const { slots, seat, player, game } = click;
  const interfaceClick: InterfaceClick = {
    ...click,
    shift: false,
    selectedSlot: null,
    selectedSpell: null,
    clicks: [],
    look: () => {},
  };
  return {
    scenePoint: scene.point !== null && !layout.covers(scene.point) ? scene.point : null,
    sceneOptions: (point, used, shift) => scene.optionsAt(point, used, shift),
    slots,
    role: SEAT_ROLES[seat],
    slotCenter: (slot) => slotCenter(panel, slot),
    slotOptions: (slot, shift) => itemOptions(slots, slot, shift, { swaps: layout.swaps }),
    find: (where, match) => {
      if (where !== "chatbox") {
        const area = { ...panel.content, ...TAB_CONTENT_SIZE };
        return middleOf(area, (point) => layout.tabOptionsAt(where, point, interfaceClick).some(match));
      }
      const modal = chatModalOf(game, player);
      const area = { ...chatModalOrigin(view), ...CHAT_MODAL_SIZE };
      return modal === null ? null : middleOf(area, (point) => chatModalOptions(modal, game, view, point).some(match));
    },
  };
}
