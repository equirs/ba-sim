import type { Point } from "../../render/camera";
import type { Player } from "../../sim/player/player";
import { emoteCenter, scrollEmotes, scrollToEmote, type EmoteScrollMode } from "./emotes-tab";
import type { SidePanelLayout, SideTab } from "./side-panel-layout";

/** The side panel's open tab and the emotes tab's scroll, which tab icons, function keys, casts and replays change. */
export class PanelTabs {
  private picked: SideTab | null = "inventory";
  /** How far down the emotes tab is scrolled, in pixels. */
  emoteScroll = 0;
  // the cast that last reopened the spellbook, so it only reopens once
  private lastAlch: { readonly player: Player; readonly tick: number } | null = null;

  /** Returns the open tab, or null when the panel is closed. A layout whose tabs can't close shows the inventory then. */
  open(layout: SidePanelLayout): SideTab | null {
    return this.picked ?? (layout.tabsClose ? null : "inventory");
  }

  /** Opens the tab as its icon or function key does, or closes it if it is open and the layout allows that. */
  press(tab: SideTab, layout: SidePanelLayout): void {
    this.picked = tab === this.open(layout) && layout.tabsClose ? null : tab;
  }

  show(tab: SideTab): void {
    this.picked = tab;
  }

  scrollEmotes(notches: number): void {
    this.emoteScroll = scrollEmotes(this.emoteScroll, notches);
  }

  /** Scrolls the emotes tab as it resets at the wave's start, to the emote if one is given, else to the top. */
  resetEmotes(scrollTo: { readonly emote: number; readonly mode: EmoteScrollMode } | null): void {
    this.emoteScroll = scrollTo === null ? 0 : scrollToEmote(scrollTo.emote, scrollTo.mode);
  }

  /** Scrolls the emote into view if it isn't, and returns its icon's center. */
  showEmote(content: Point, index: number): Point {
    if (emoteCenter(content, index, this.emoteScroll) === null) {
      this.emoteScroll = scrollToEmote(index, "middle");
    }
    return emoteCenter(content, index, this.emoteScroll) ?? content;
  }

  /** Reopens the spellbook as the player's cast lands, as the server does, and returns whether it did. */
  reopenSpellbook(player: Player, tick: number): boolean {
    const seen = this.lastAlch?.player === player && this.lastAlch.tick === tick;
    if (player.alchedOn !== tick || seen) {
      return false;
    }
    this.lastAlch = { player, tick };
    this.picked = "spellbook";
    return true;
  }
}
