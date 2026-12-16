import type { Point } from "../render/camera";
import type { DisplayOptions } from "../render/view";
import type { Command } from "../sim/commands/commands";
import { SEAT_ROLES, type Seat } from "../sim/player/scroll-order";
import type { Tile } from "../sim/tile";
import { calledItem, calledStyle, highlightCallOption } from "../ui/plugins/call-highlights";
import type { MenuEntry } from "../ui/menus/context-menu";
import type { ReplayedClick } from "../ui/replayed-clicks";
import { ItemDrag } from "../ui/input/item-drag";
import { dragDelay, HeldKeys } from "../ui/input/anti-drag";
import { itemOptions } from "../ui/menus/item-options";
import { selectionText, type MenuOption } from "../ui/menus/menu-options";
import { drawBaWidget } from "./interfaces/ba-widget";
import { inChatbox } from "./chat/chatbox";
import { Chat } from "./chat/chat";
import { chatModalOf, chatModalOptions, drawChatModal, type ChatModal } from "./chat/chat-modal";
import type { MainModal } from "./interfaces/main-modal-layouts";
import { mainModalCovers, mainModalOptions } from "./interfaces/main-modals";
import { drawGameViewLayer } from "./game-view-layer";
import { ClickCross } from "./overlays/click-cross";
import type { GuiAssets } from "./gui-assets";
import { Minimap } from "./minimap/minimap";
import { PluginOverlays } from "./overlays/plugin-overlays";
import { Orbs } from "./minimap/orbs";
import { compassOptions } from "./minimap/compass";
import type { BookOwner } from "./tabs/spellbook-layout";
import { drawHoverText } from "./overlays/mouseover";
import { RightClickMenu } from "./right-click-menu";
import { inEmotesTab, type EmoteScrollMode } from "./tabs/emotes-tab";
import { PanelTabs } from "./tabs/panel-tabs";
import { litPrayers } from "./tabs/prayer-tab";
import { TabContents } from "./tabs/tab-contents";
import { bagEggRuns } from "../render/motion/count-labels";
import { drawSidePanel, inSidePanel, slotAt, tabAt, tabStoneOptions } from "./tabs/side-panel";
import { ReplayPlayer } from "./replay/replay-player";
import { replaySteps, type ReplayScene } from "./replay/replay-steps";
import { replaySurface } from "./replay/replay-surface";
import { shownAttackStyle } from "./tabs/combat-tab";
import { sidePanelLayout, type SidePanelLayout, type SideTab } from "./tabs/side-panel-layout";
import { fitCanvas, type GuiCanvas, type Size } from "./gui-canvas";
import type { LoadoutSession, LoadoutView } from "./interfaces/loadout-session";
import { PinPad } from "./interfaces/pin-pad";
import type { GuiFrame, InterfaceClick, ReplayClick } from "./gui-frame";

/**
 * Draws the client's interface over the game view in a resizable layout: the click cross, the defender's interface,
 * the minimap, the chatbox, the side panel's inventory, the right-click menu and the mouseover tooltips. It finds the
 * options under the pointer where it covers the view.
 */
export class ClientGui {
  readonly canvas: HTMLCanvasElement;
  readonly menu: RightClickMenu;
  private readonly keys = new HeldKeys();
  readonly drag = new ItemDrag(() => dragDelay(this.display, this.keys));
  readonly cross = new ClickCross();
  // the plain art leaves out the minimap, its compass and the XP orb
  private readonly minimap = new Minimap(() => this.assets.kind === "jagex");
  readonly overlays: PluginOverlays;
  private readonly orbs: Orbs;
  private readonly ctx: CanvasRenderingContext2D;
  readonly replay: ReplayPlayer;
  // the interface the last frame drew over the chat, if any
  private modal: ChatModal | null = null;
  readonly chat: Chat;
  private mainModal: MainModal | null = null;
  /** The bank PIN pad over the game view, which takes the digit keys while it's open. */
  readonly pinPad = new PinPad();
  private readonly tabs = new PanelTabs();
  private readonly contents: TabContents;
  /** The loadout window open over the game view, which takes every click on the interface. */
  loadout: LoadoutSession | null = null;

  constructor(
    area: HTMLElement,
    private readonly assets: GuiAssets,
    private readonly display: DisplayOptions,
    storage: Storage | null,
  ) {
    this.contents = new TabContents(assets, storage);
    this.chat = new Chat(display, () => this.size());
    this.overlays = new PluginOverlays(storage);
    this.orbs = new Orbs(storage);
    this.canvas = document.createElement("canvas");
    this.canvas.className = "view__gui";
    area.append(this.canvas);
    this.ctx = this.canvas.getContext("2d")!;
    this.menu = new RightClickMenu(assets.fonts.bold12);
    this.replay = new ReplayPlayer(new RightClickMenu(assets.fonts.bold12), {
      showTab: (tab) => this.showTab(tab),
      showEmote: (index) => this.tabs.showEmote(this.panel().content, index),
      showCross: (point, red, now) => this.cross.showAt(point, red, now),
      size: () => this.size(),
    });
  }

  /** Opens the right-click menu at the point. */
  openMenu(entries: readonly MenuEntry[], point: Point): void {
    this.menu.open(entries, point, this.size());
  }

  /**
   * Shows a recorded click as the player would have made it: the tab it needs, the item chosen to use, a held item, the
   * right-click menu with its line hovered, and a cross where it lands, interface clicks too.
   */
  showReplayedClick(replayed: ReplayedClick, scene: ReplayScene, click: ReplayClick, now: number): void {
    const layout = {
      panel: this.panel(),
      view: this.size(),
      covers: (point: Point) => this.covers(point),
      tabOptionsAt: this.tabOptionsAt.bind(this),
      swaps: this.display,
    };
    const surface = replaySurface(scene, click, layout);
    this.replay.show(replayed, (early) => replaySteps(replayed.command, surface, early), now);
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
      this.loadout !== null ||
      inSidePanel(this.panel(), point, tabOpen) ||
      inChatbox(view, point, clicks) ||
      this.mainModalCovers(view, point) ||
      this.minimap.covers(view, point) ||
      this.orbs.covers(view, point)
    );
  }

  /** Resets the minimap's zoom if the point is on the map, and returns whether it was. */
  resetMinimapZoom(point: Point): boolean {
    return this.minimap.resetZoom(this.size(), point);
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
      this.tabs.press(tab, panel);
    }
    return tab !== null;
  }

  /** Opens the tab for its function key, which acts like clicking the tab's icon. */
  pressTabKey(tab: SideTab): void {
    this.tabs.press(tab, this.panel());
  }

  /** Opens the tab. */
  showTab(tab: SideTab): void {
    this.tabs.show(tab);
  }

  /**
   * Scrolls the loadout list, minimap, emotes or chat under the point by wheel notches, and returns whether there was
   * one. The chat only takes the wheel with its setting on.
   */
  scroll(point: Point, notches: number): boolean {
    const list = this.loadout?.window.scroll(this.size(), this.display.clientLayout, point, notches) === true;
    if (list || this.minimap.scroll(this.size(), point, notches)) {
      return true;
    }
    if (this.modal === null && this.chat.wheel(this.size(), point, notches)) {
      return true;
    }
    if (this.openTab() !== "emotes" || !inEmotesTab(this.panel().content, point)) {
      return false;
    }
    this.tabs.scrollEmotes(notches);
    return true;
  }

  /** Presses the chat's scrollbar at the point, if it shows there, and returns whether it does. */
  pressChatScrollbar(point: Point, now: number): boolean {
    return this.modal === null && this.chat.scroll.press(point, now);
  }

  /** Scrolls the emotes tab as it resets at the wave's start, to the emote if one is given, else to the top. */
  resetEmotes(scrollTo: { readonly emote: number; readonly mode: EmoteScrollMode } | null): void {
    this.tabs.resetEmotes(scrollTo);
  }

  /** Returns the options of the interface under the point. With an item selected, only other items take it. */
  optionsAt(point: Point, click: InterfaceClick): MenuOption[] {
    const { slots, shift, selectedSlot, selectedSpell } = click;
    if (this.loadout !== null) {
      return this.loadout.optionsAt(point, this.loadoutView());
    }
    const view = this.size();
    const modalOptions = this.modalOptionsAt(view, point, click);
    if (modalOptions !== null) {
      return selectedSlot === null ? modalOptions : [];
    }
    const fixedOptions = this.fixedOptionsAt(view, point, click);
    if (fixedOptions !== null) {
      return selectedSlot === null ? fixedOptions : [];
    }
    const tab = this.openTab();
    if (tab !== null && tab !== "inventory" && tabAt(this.panel(), point) === null) {
      return selectedSlot === null ? this.tabOptionsAt(tab, point, click) : [];
    }
    const slot = this.slotAt(point);
    if (slot === null) {
      return [];
    }
    return itemOptions(slots, slot, shift, { slot: selectedSlot, spell: selectedSpell, swaps: this.display });
  }

  // whether the PIN pad or another modal over the game view covers the point
  private mainModalCovers(view: Size, point: Point): boolean {
    const [canvas, layout] = [{ assets: this.assets, view }, this.display.clientLayout];
    const modal = this.mainModal !== null && mainModalCovers(canvas, this.mainModal, layout, point);
    return modal || this.pinPad.covers(view, layout, point);
  }

  // the options of a modal under the point: the game view's close button, or anything in the chatbox's modal
  private modalOptionsAt(view: Size, point: Point, { game }: InterfaceClick): MenuOption[] | null {
    const layout = this.display.clientLayout;
    if (this.mainModalCovers(view, point)) {
      return this.pinPad.optionsAt(view, layout, point) ?? mainModalOptions(view, this.mainModal!, layout, point);
    }
    if (this.modal !== null && inChatbox(view, point, { clickThrough: false, scrollbarLeft: false })) {
      return chatModalOptions(this.modal, game, view, point);
    }
    return null;
  }

  /** Draws the interface, with tooltips for the options under the pointer while the menu is closed. */
  render(frame: GuiFrame): void {
    const { game, player, progress, msSinceTick, pointer, yaw, destination } = frame;
    const view = this.size();
    const ratio = fitCanvas(this.canvas, view);
    const canvas: GuiCanvas = { ctx: this.ctx, assets: this.assets, view };
    this.ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    // the client's art is pixel art, so it scales without blurring
    this.ctx.imageSmoothingEnabled = false;
    this.ctx.clearRect(0, 0, view.width, view.height);
    const now = performance.now();
    this.replay.update(now, this.tabs.reopenSpellbook(player, game.ticks));
    this.mainModal = drawGameViewLayer(canvas, frame, this.display, this.menu.isOpen ? null : frame.pointer);
    this.pinPad.draw(canvas, player, this.display.clientLayout, this.menu.isOpen ? null : pointer);
    this.overlays.draw(canvas, frame, this.display);
    this.cross.draw(canvas, now);
    drawBaWidget(canvas, { game, player, msSinceTick }, { ...this.display, xpDrops: this.orbs.xpDrops.shown });
    this.minimap.draw(canvas, { game, player, progress, yaw, destination, range: this.display });
    const orbs = { hiding: this.display, role: SEAT_ROLES[frame.seat], withXpOrb: this.minimap.drawn() };
    this.orbs.draw(canvas, player, orbs, this.menu.isOpen ? null : pointer);
    this.modal = chatModalOf(game, player);
    const livePointer = this.menu.isOpen ? null : pointer;
    this.chat.draw(canvas, frame, { livePointer, modalOpen: this.modal !== null, now });
    if (this.modal !== null) {
      drawChatModal(canvas, this.modal, game, this.replay.interfacePointer(now) ?? livePointer);
    }
    this.drawPanelTab(canvas, frame, now);
    this.overlays.drawAboveWidgets(canvas, frame, { layout: this.panel(), tab: this.openTab(), drag: this.drag, now });
    this.loadout?.window.draw(canvas, this.display.clientLayout, this.menu.isOpen ? null : pointer);
    const highlight = <T extends { readonly command?: Command | null }>(options: readonly T[]) =>
      highlightCallOption(options, game, player, this.display);
    if (this.menu.isOpen) {
      if (pointer !== null) {
        this.menu.hover(pointer, now);
      }
      this.menu.draw(canvas, pointer, highlight, this.display.menuAlpha);
    } else {
      this.replay.drawOver(canvas, now, this.display.menuAlpha);
      const { slots, selectedSlot, selectedSpell, options } = frame;
      const selection = selectionText(slots, selectedSlot, selectedSpell);
      drawHoverText(canvas, highlight(options), pointer, { selection, tooltips: this.display.mouseTooltips });
    }
  }

  // the options of the compass, an orb or a tab stone, or null off them. A tab's first option acts as a click on it
  private fixedOptionsAt(view: Size, point: Point, click: InterfaceClick): MenuOption[] | null {
    if (this.minimap.onCompass(view, point)) {
      return compassOptions(click.look);
    }
    const tab = tabAt(this.panel(), point);
    const tabOptions = tab === null ? null : tabStoneOptions(tab, () => this.pressTabKey(tab));
    return this.orbs.optionsAt(view, point, click.player) ?? tabOptions;
  }

  private tabOptionsAt(tab: Exclude<SideTab, "inventory">, point: Point, click: InterfaceClick): MenuOption[] {
    const context = {
      content: this.panel().content,
      owner: this.bookOwner(click.seat),
      emoteScroll: this.tabs.emoteScroll,
    };
    return this.contents.optionsAt(tab, point, click, context);
  }

  private drawPanelTab(canvas: GuiCanvas, frame: GuiFrame, now: number): void {
    const { game, seat, selectedSlot, selectedSpell, pointer } = frame;
    this.drag.check(now);
    // the loadout window's tabs show the loadout
    const player = this.loadout?.window.player ?? frame.player;
    drawSidePanel(canvas, this.panel(), {
      tab: this.openTab(),
      emoteScroll: this.tabs.emoteScroll,
      slots: this.loadout === null ? frame.slots : player.inventory.slots,
      quantityAt: (slot) => player.inventory.quantityAt(slot),
      player,
      held: this.loadout?.window.heldSlot ?? this.drag.held ?? this.replay.held(now),
      bagEggs: this.display.showBagEggs ? bagEggRuns(player.eggBag) : [],
      selected: selectedSlot ?? this.replay.selection.slot,
      highlighted: calledItem(game, player, this.display),
      calledStyle: calledStyle(game, player, this.display),
      attackStyle: shownAttackStyle(player, frame.clicks),
      transparent: this.display.transparentSidePanel,
      spellbook: this.contents.spellbook,
      prayer: this.contents.prayer,
      prayerFrame: { lit: litPrayers(frame.clicks), pointer: this.tabPointer(now, pointer), now },
      spellbookFrame: {
        owner: this.bookOwner(seat),
        selected: selectedSpell ?? this.replay.selection.spell,
        pointer: this.tabPointer(now, pointer),
      },
    });
  }

  // the pointer the open tab shows hovering, which a replayed click moves
  private tabPointer(now: number, pointer: Point | null): Point | null {
    return this.menu.isOpen ? null : (this.replay.interfacePointer(now) ?? pointer);
  }

  /** Where the interface lies, which the loadout window places its parts by. */
  loadoutView(): LoadoutView {
    return { view: this.size(), layout: this.display.clientLayout, panel: this.panel(), tab: this.openTab() };
  }

  private size(): Size {
    return { width: this.canvas.clientWidth, height: this.canvas.clientHeight };
  }

  private panel(): SidePanelLayout {
    const border = this.display.steelPanelBorder ? "steel" : "stone";
    return sidePanelLayout(this.display.clientLayout, this.size(), border);
  }

  // the sim gives only healers the explorer's ring, and the order setting is theirs
  private bookOwner(seat: Seat): BookOwner {
    const healer = SEAT_ROLES[seat] === "healer";
    return { hasRing: healer, lowAlchFirst: healer && this.display.lowAlchFirst };
  }

  private openTab(): SideTab | null {
    return this.tabs.open(this.panel());
  }
}
