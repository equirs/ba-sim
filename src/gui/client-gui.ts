import type { Point } from "../render/camera";
import type { ActorAnchor, DisplayOptions } from "../render/view";
import type { Command } from "../sim/commands";
import type { Game } from "../sim/game";
import type { Healer } from "../sim/healers/healer";
import type { Player } from "../sim/player";
import type { Seat } from "../sim/scroll-order";
import type { Tile } from "../sim/tile";
import type { ItemKind } from "../sim/items";
import type { MenuEntry } from "../ui/context-menu";
import { ItemDrag } from "../ui/item-drag";
import { itemOptions, selectedItemText, type MenuOption } from "../ui/menu-options";
import { drawBaWidget } from "./ba-widget";
import { drawChatbox, inChatbox } from "./chatbox";
import { ClickCross } from "./click-cross";
import type { GuiAssets } from "./gui-assets";
import { Minimap } from "./minimap";
import { drawCursorTooltip, drawMouseover } from "./mouseover";
import { drawHealerOverheads } from "./overheads";
import { RightClickMenu } from "./right-click-menu";
import { EMOTES } from "./emote-list";
import { emoteAt, inEmotesTab, scrollEmotes, scrollToEmote, type EmoteScrollMode } from "./emotes-tab";
import { drawSidePanel, inSidePanel, slotAt, tabAt } from "./side-panel";
import { sidePanelLayout, type SidePanelLayout, type SideTab } from "./side-panel-layout";
import type { GuiCanvas, Size } from "./gui-canvas";

type Slots = readonly (ItemKind | null)[];

// how long a replayed inventory click holds its item down
const REPLAYED_PRESS_MS = 100;
// the name on the chatbox's input line, since the sim has no account
const PLAYER_NAME = "Defender";

/** What a click on the interface acts on: the inventory as shown, and the seat played. */
export interface InterfaceClick {
  readonly slots: Slots;
  readonly shift: boolean;
  readonly seat: Seat;
  /** The slot of the item selected to use on something. */
  readonly selectedSlot: number | null;
}

/** What the interface shows this frame. */
export interface GuiFrame {
  readonly game: Game;
  readonly player: Player;
  /** How far the current tick has advanced, from 0 to 1. */
  readonly progress: number;
  readonly msSinceTick: number;
  readonly slots: Slots;
  /** The slot of the item selected to use on something. */
  readonly selectedSlot: number | null;
  readonly pointer: Point | null;
  /** The options under the pointer, the left-click one first. */
  readonly options: readonly MenuOption[];
  /** The camera's turn in radians, clockwise from north looking down, which turns the minimap. */
  readonly yaw: number;
  readonly destination: Tile | null;
  /** Where the healers in sight draw their health bars and hitsplats. */
  readonly healerAnchors: ReadonlyMap<Healer, ActorAnchor>;
}

/**
 * Draws the client's interface over the game view in a resizable layout: the click cross, the defender's interface,
 * the minimap, the chatbox, the side panel's inventory, the right-click menu and the mouseover tooltips. It finds the
 * options under the pointer where it covers the view.
 */
export class ClientGui {
  readonly canvas: HTMLCanvasElement;
  readonly menu: RightClickMenu;
  readonly drag = new ItemDrag();
  readonly cross = new ClickCross();
  private readonly minimap = new Minimap();
  private readonly ctx: CanvasRenderingContext2D;
  private replayedPress: { readonly slot: number; readonly until: number } | null = null;
  private pickedTab: SideTab | null = "inventory";
  private emoteScroll = 0;

  constructor(
    area: HTMLElement,
    private readonly assets: GuiAssets,
    private readonly display: DisplayOptions,
  ) {
    this.canvas = document.createElement("canvas");
    this.canvas.className = "view__gui";
    area.append(this.canvas);
    this.ctx = this.canvas.getContext("2d")!;
    this.menu = new RightClickMenu(assets.fonts.bold12);
  }

  /** Opens the right-click menu at the point. */
  openMenu(entries: readonly MenuEntry[], point: Point): void {
    this.menu.open(entries, point, this.size());
  }

  /**
   * Shows a recorded click as the client draws a live one: a cross where it lands in the view, if in sight, or the
   * pressed inventory item.
   */
  showReplayedClick(command: Command, point: Point | null, now: number): void {
    if (command.type === "drop" || command.type === "destroy") {
      this.replayedPress = { slot: command.slot, until: now + REPLAYED_PRESS_MS };
    } else if (command.type === "swap") {
      this.replayedPress = { slot: command.from, until: now + REPLAYED_PRESS_MS };
    } else if (command.type === "use-item") {
      this.replayedPress = { slot: command.to, until: now + REPLAYED_PRESS_MS };
    } else if (point !== null && !this.covers(point)) {
      this.cross.show(command, point, now);
    }
  }

  /** Returns whether the interface covers the point, so clicks there don't reach the game view. */
  covers(point: Point): boolean {
    const view = this.size();
    const clicks = {
      clickThrough: this.display.transparentChatbox && this.display.clickThroughChatbox,
      scrollbarLeft: this.display.chatScrollbarLeft,
    };
    const tabOpen = this.openTab() !== null;
    return (
      inSidePanel(this.panel(), point, tabOpen) || inChatbox(view, point, clicks) || this.minimap.covers(view, point)
    );
  }

  /** Returns the tile a click on the minimap walks to, or null when the point is off the map. */
  minimapTileAt(point: Point): Tile | null {
    return this.minimap.tileAt(this.size(), point);
  }

  /** Returns the inventory slot under the point, or null if the inventory tab is closed. */
  slotAt(point: Point): number | null {
    return this.openTab() === "inventory" ? slotAt(this.panel(), point) : null;
  }

  /**
   * Opens the side panel tab whose icon is under the point, or closes it if it is open and the layout allows that.
   * Returns whether there was a tab.
   */
  pressTab(point: Point): boolean {
    const panel = this.panel();
    const tab = tabAt(panel, point);
    if (tab !== null) {
      this.pickedTab = tab === this.openTab() && panel.tabsClose ? null : tab;
    }
    return tab !== null;
  }

  /** Scrolls the list under the point by wheel notches, and returns whether there was one. */
  scroll(point: Point, notches: number): boolean {
    if (this.openTab() !== "emotes" || !inEmotesTab(this.panel().content, point)) {
      return false;
    }
    this.emoteScroll = scrollEmotes(this.emoteScroll, notches);
    return true;
  }

  /** Scrolls the emotes tab as it resets at the wave's start, to the emote if one is given, else to the top. */
  resetEmotes(scrollTo: { readonly emote: number; readonly mode: EmoteScrollMode } | null): void {
    this.emoteScroll = scrollTo === null ? 0 : scrollToEmote(scrollTo.emote, scrollTo.mode);
  }

  /** Returns the options of the interface under the point. With an item selected, only other items take it. */
  optionsAt(point: Point, { slots, shift, seat, selectedSlot }: InterfaceClick): MenuOption[] {
    if (this.openTab() === "emotes") {
      const emote = emoteAt(this.panel().content, point, this.emoteScroll);
      return emote === null || selectedSlot !== null ? [] : emoteOptions(emote, seat);
    }
    const slot = this.slotAt(point);
    return slot === null ? [] : itemOptions(slots, slot, shift, selectedSlot);
  }

  /** Draws the interface, with tooltips for the options under the pointer while the menu is closed. */
  render({
    game,
    player,
    progress,
    msSinceTick,
    slots,
    selectedSlot,
    pointer,
    options,
    yaw,
    destination,
    healerAnchors,
  }: GuiFrame): void {
    const view = this.size();
    const ratio = window.devicePixelRatio || 1;
    if (
      this.canvas.width !== Math.round(view.width * ratio) ||
      this.canvas.height !== Math.round(view.height * ratio)
    ) {
      this.canvas.width = Math.round(view.width * ratio);
      this.canvas.height = Math.round(view.height * ratio);
    }
    const canvas: GuiCanvas = { ctx: this.ctx, assets: this.assets, view };
    this.ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    // the client's art is pixel art, so it scales without blurring
    this.ctx.imageSmoothingEnabled = false;
    this.ctx.clearRect(0, 0, view.width, view.height);
    const now = performance.now();
    // the client draws these with the game view, under its interfaces
    drawHealerOverheads(canvas, healerAnchors, game.ticks + progress);
    this.cross.draw(canvas, now);
    drawBaWidget(canvas, game, player, msSinceTick);
    this.minimap.draw(canvas, { game, player, progress, yaw, destination });
    drawChatbox(canvas, {
      messages: game.messages.filter(({ to }) => to === null || to === player),
      name: PLAYER_NAME,
      pointer: this.menu.isOpen ? null : pointer,
      transparent: this.display.transparentChatbox,
      scrollbarLeft: this.display.chatScrollbarLeft,
    });
    const highlighted = this.display.highlightCalledFood ? game.calledFood(player) : null;
    drawSidePanel(canvas, this.panel(), {
      tab: this.openTab(),
      emoteScroll: this.emoteScroll,
      slots,
      held: this.drag.held ?? this.replayedHold(now),
      selected: selectedSlot,
      highlighted,
      transparent: this.display.transparentSidePanel,
    });
    if (this.menu.isOpen) {
      if (pointer !== null) {
        this.menu.hover(pointer, now);
      }
      this.menu.draw(canvas, pointer);
    } else {
      this.drawHoverText(canvas, options, pointer, selectedSlot === null ? null : (slots[selectedSlot] ?? null));
    }
  }

  private drawHoverText(
    canvas: GuiCanvas,
    options: readonly MenuOption[],
    pointer: Point | null,
    selectedItem: ItemKind | null,
  ): void {
    drawMouseover(canvas, options, selectedItem === null ? null : selectedItemText(selectedItem));
    if (pointer !== null && this.display.mouseTooltips) {
      drawCursorTooltip(canvas, options, pointer);
    }
  }

  private replayedHold(now: number): { readonly slot: number; readonly offset: Point } | null {
    const press = this.replayedPress;
    return press !== null && now < press.until ? { slot: press.slot, offset: { x: 0, y: 0 } } : null;
  }

  private size(): Size {
    return { width: this.canvas.clientWidth, height: this.canvas.clientHeight };
  }

  private panel(): SidePanelLayout {
    const border = this.display.steelPanelBorder ? "steel" : "stone";
    return sidePanelLayout(this.display.clientLayout, this.size(), border);
  }

  // a layout whose tabs can't close opens the inventory when switched to with the panel closed
  private openTab(): SideTab | null {
    return this.pickedTab ?? (this.panel().tabsClose ? null : "inventory");
  }
}

// emotes the sim plays: the zombie hand as a short stall, and the skill cape as a Herblore cape a teammate wears
function emoteOptions(index: number, seat: Seat): MenuOption[] {
  const { name } = EMOTES[index]!;
  const target = { name, kind: "item" } as const;
  if (name === "Zombie Hand") {
    return [{ action: "Perform", target, command: { type: "emote" } }];
  }
  if (name === "Skill Cape" && seat !== "defender") {
    return [{ action: "Perform", target, command: { type: "stall", stall: "herblore-cape" } }];
  }
  return [];
}
