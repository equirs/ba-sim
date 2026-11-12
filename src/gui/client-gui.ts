import { heardItem } from "../sim/horn-calls";
import type { Point } from "../render/camera";
import type { ActorAnchor, DisplayOptions, OverheadNpc } from "../render/view";
import type { AlchSpell, Command } from "../sim/commands";
import type { Game } from "../sim/game";
import type { Player } from "../sim/player";
import { SEAT_ROLES, type Seat } from "../sim/scroll-order";
import type { Tile } from "../sim/tile";
import { inventoryCall, type ItemKind } from "../sim/items";
import type { MenuEntry } from "../ui/context-menu";
import { ItemDrag } from "../ui/item-drag";
import { castOptions, itemOptions, selectionText, type MenuOption, type MenuText } from "../ui/menu-options";
import { drawBaWidget } from "./ba-widget";
import { drawChatbox, inChatbox } from "./chatbox";
import { chatModalOf, chatModalOptions, drawChatModal, type ChatModal } from "./chat-modal";
import { ClickCross } from "./click-cross";
import type { GuiAssets } from "./gui-assets";
import { Minimap } from "./minimap";
import { SpellFilters } from "./spell-filters";
import type { BookOwner } from "./spellbook-layout";
import { SpellbookTab } from "./spellbook-tab";
import { drawCursorTooltip, drawMouseover } from "./mouseover";
import { drawPoisonInfo, drawNpcOverheads } from "./overheads";
import { RightClickMenu } from "./right-click-menu";
import { emoteAt, emoteOptions, inEmotesTab, scrollEmotes, scrollToEmote, type EmoteScrollMode } from "./emotes-tab";
import { bagEggRuns } from "../render/count-labels";
import { drawSidePanel, inSidePanel, slotAt, tabAt } from "./side-panel";
import { drawOverheadChat } from "./overhead-chat";
import { combatOptionsAt } from "./combat-tab";
import { equipmentOptionsAt } from "./equipment-tab";
import { sidePanelLayout, type SidePanelLayout, type SideTab } from "./side-panel-layout";
import type { GuiCanvas, Size } from "./gui-canvas";

type Slots = readonly (ItemKind | null)[];

// how long a replayed inventory click holds its item down
const REPLAYED_PRESS_MS = 100;

/** What a click on the interface acts on: the inventory as shown, and the seat played. */
export interface InterfaceClick {
  /** The game, whose launchers' counts the egg launcher's menu shows. */
  readonly game: Game;
  readonly slots: Slots;
  readonly shift: boolean;
  readonly seat: Seat;
  /** The slot of the item selected to use on something. */
  readonly selectedSlot: number | null;
  /** The spell selected to cast on an item. */
  readonly selectedSpell: AlchSpell | null;
  /** The player played, whose worn equipment and combat options the tabs show. */
  readonly player: Player;
}

/** What the interface shows this frame. */
export interface GuiFrame {
  readonly game: Game;
  readonly player: Player;
  /** The player's name on the chatbox's input line, which stands in for an account's. */
  readonly name: string;
  readonly seat: Seat;
  /** How far the current tick has advanced, from 0 to 1. */
  readonly progress: number;
  readonly msSinceTick: number;
  readonly slots: Slots;
  /** The slot of the item selected to use on something. */
  readonly selectedSlot: number | null;
  /** The spell selected to cast on an item. */
  readonly selectedSpell: AlchSpell | null;
  readonly pointer: Point | null;
  /** The options under the pointer, the left-click one first. */
  readonly options: readonly MenuOption[];
  /** The camera's turn in radians, clockwise from north looking down, which turns the minimap. */
  readonly yaw: number;
  readonly destination: Tile | null;
  /** Where the penance in sight draw their health bars and hitsplats. */
  readonly npcAnchors: ReadonlyMap<OverheadNpc, ActorAnchor>;
  /** Where the players draw their overhead chat. */
  readonly playerAnchors: ReadonlyMap<Player, ActorAnchor>;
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
  // the interface the last frame drew over the chat, if any
  private modal: ChatModal | null = null;
  private pickedTab: SideTab | null = "inventory";
  private emoteScroll = 0;
  private readonly spellbook: SpellbookTab;
  // the cast that last reopened the spellbook, so it only reopens once
  private lastAlch: { readonly player: Player; readonly tick: number } | null = null;

  constructor(
    area: HTMLElement,
    private readonly assets: GuiAssets,
    private readonly display: DisplayOptions,
    storage: Storage | null,
  ) {
    const filterSets = {
      healer: new SpellFilters(storage, "ba-sim.spell-filters.healer", ["combat", "teleport"]),
      others: new SpellFilters(storage, "ba-sim.spell-filters.others"),
    };
    this.spellbook = new SpellbookTab(filterSets, assets.fonts.plain11);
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
    } else if (command.type === "alch") {
      this.replayedPress = { slot: command.slot, until: now + REPLAYED_PRESS_MS };
    } else if (point !== null && !this.covers(point)) {
      this.cross.show(command, point, now);
    }
  }

  /** Returns whether the interface covers the point, so clicks there don't reach the game view. */
  covers(point: Point): boolean {
    const view = this.size();
    const clicks = {
      clickThrough: this.display.transparentChatbox && this.display.clickThroughChatbox && this.modal === null,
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

  /** Opens the tab for its function key, which acts like clicking the tab's icon. */
  pressTabKey(tab: SideTab): void {
    this.pickedTab = tab === this.openTab() && this.panel().tabsClose ? null : tab;
  }

  /** Opens the tab. */
  showTab(tab: SideTab): void {
    this.pickedTab = tab;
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
  optionsAt(point: Point, click: InterfaceClick): MenuOption[] {
    const { game, slots, shift, selectedSlot, selectedSpell } = click;
    const view = this.size();
    if (this.modal !== null && inChatbox(view, point, { clickThrough: false, scrollbarLeft: false })) {
      return selectedSlot === null ? chatModalOptions(this.modal, game, view, point) : [];
    }
    const tab = this.openTab();
    if (tab !== null && tab !== "inventory" && tabAt(this.panel(), point) === null) {
      return selectedSlot === null ? this.tabOptionsAt(tab, point, click) : [];
    }
    const slot = this.slotAt(point);
    if (slot === null) {
      return [];
    }
    return selectedSpell === null
      ? itemOptions(slots, slot, shift, selectedSlot)
      : castOptions(slots, slot, selectedSpell);
  }

  /** Draws the interface, with tooltips for the options under the pointer while the menu is closed. */
  render(frame: GuiFrame): void {
    const { game, player, name, progress, msSinceTick, pointer, yaw, destination, npcAnchors } = frame;
    this.reopenSpellbook(player, game.ticks);
    const view = this.size();
    const ratio = this.fitCanvas(view);
    const canvas: GuiCanvas = { ctx: this.ctx, assets: this.assets, view };
    this.ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    // the client's art is pixel art, so it scales without blurring
    this.ctx.imageSmoothingEnabled = false;
    this.ctx.clearRect(0, 0, view.width, view.height);
    const now = performance.now();
    // the client draws these with the game view, under its interfaces
    drawNpcOverheads(canvas, npcAnchors, { ticks: game.ticks + progress, viewer: player });
    drawPoisonInfo(canvas, npcAnchors, { npcOrder: game.npcOrder(player), ticks: game.ticks, options: this.display });
    drawOverheadChat(canvas, frame.playerAnchors, {
      messages: game.messages,
      viewer: player,
      ticks: game.ticks + progress,
    });
    this.cross.draw(canvas, now);
    drawBaWidget(canvas, { game, player, msSinceTick }, this.display.callAlwaysVisible);
    this.minimap.draw(canvas, { game, player, progress, yaw, destination });
    this.modal = chatModalOf(player);
    const livePointer = this.menu.isOpen ? null : pointer;
    drawChatbox(canvas, {
      // others' public chat only shows over their heads
      messages: game.messages.filter(({ to, from }) =>
        from === undefined ? to === null || to === player : from === player,
      ),
      name,
      pointer: livePointer,
      transparent: this.display.transparentChatbox,
      messageTimes: this.display.showMessageTimes,
      scrollbarLeft: this.display.chatScrollbarLeft,
      modalOpen: this.modal !== null,
    });
    if (this.modal !== null) {
      drawChatModal(canvas, this.modal, game, livePointer);
    }
    this.drawPanelTab(canvas, frame, now);
    if (this.menu.isOpen) {
      if (pointer !== null) {
        this.menu.hover(pointer, now);
      }
      this.menu.draw(canvas, pointer);
    } else {
      const { slots, selectedSlot, selectedSpell, options } = frame;
      this.drawHoverText(canvas, options, pointer, selectionText(slots, selectedSlot, selectedSpell));
    }
  }

  private tabOptionsAt(
    tab: Exclude<SideTab, "inventory">,
    point: Point,
    { seat, player }: InterfaceClick,
  ): MenuOption[] {
    const { content } = this.panel();
    switch (tab) {
      case "spellbook":
        return this.spellbook.optionsAt(content, point, this.bookOwner(seat));
      case "equipment":
        return equipmentOptionsAt(content, point, player.equipment);
      case "combat":
        return combatOptionsAt(content, point, player);
      case "emotes": {
        const emote = emoteAt(content, point, this.emoteScroll);
        return emote === null ? [] : emoteOptions(emote, seat);
      }
    }
  }

  private drawPanelTab(canvas: GuiCanvas, frame: GuiFrame, now: number): void {
    const { game, player, seat, slots, selectedSlot, selectedSpell, pointer } = frame;
    drawSidePanel(canvas, this.panel(), {
      tab: this.openTab(),
      emoteScroll: this.emoteScroll,
      slots,
      quantityAt: (slot) => player.inventory.quantityAt(slot),
      player,
      held: this.drag.held ?? this.replayedHold(now),
      bagEggs: this.display.showBagEggs ? bagEggRuns(player.eggBag) : [],
      selected: selectedSlot,
      highlighted: this.display.highlightCalledFood
        ? inventoryCall(heardItem(game, player, this.display.callAlwaysVisible))
        : null,
      transparent: this.display.transparentSidePanel,
      spellbook: this.spellbook,
      spellbookFrame: {
        owner: this.bookOwner(seat),
        selected: selectedSpell,
        pointer: this.menu.isOpen ? null : pointer,
      },
    });
  }

  // keeps the canvas at the view's size in device pixels, and returns the pixels per client pixel
  private fitCanvas(view: Size): number {
    const ratio = window.devicePixelRatio || 1;
    const [width, height] = [Math.round(view.width * ratio), Math.round(view.height * ratio)];
    if (this.canvas.width !== width || this.canvas.height !== height) {
      this.canvas.width = width;
      this.canvas.height = height;
    }
    return ratio;
  }

  private drawHoverText(
    canvas: GuiCanvas,
    options: readonly MenuOption[],
    pointer: Point | null,
    selection: MenuText | null,
  ): void {
    drawMouseover(canvas, options, selection);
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
  // the server reopens the spellbook as a cast lands
  private reopenSpellbook(player: Player, tick: number): void {
    const seen = this.lastAlch?.player === player && this.lastAlch.tick === tick;
    if (player.alchedOn === tick && !seen) {
      this.lastAlch = { player, tick };
      this.pickedTab = "spellbook";
    }
  }

  // the sim gives only healers the explorer's ring, and the order setting is theirs
  private bookOwner(seat: Seat): BookOwner {
    const healer = SEAT_ROLES[seat] === "healer";
    return { hasRing: healer, lowAlchFirst: healer && this.display.lowAlchFirst };
  }

  private openTab(): SideTab | null {
    return this.pickedTab ?? (this.panel().tabsClose ? null : "inventory");
  }
}
