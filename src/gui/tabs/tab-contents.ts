import type { Point } from "../../render/camera";
import type { MenuOption } from "../../ui/menus/menu-options";
import { accountOptionsAt } from "./account-tab";
import { combatOptionsAt } from "./combat-tab";
import { emoteAt, emoteOptions } from "./emotes-tab";
import { equipmentOptionsAt } from "./equipment-tab";
import { fixedGear } from "./fixed-gear";
import type { GuiAssets } from "../gui-assets";
import type { InterfaceClick } from "../gui-frame";
import { litPrayers, PrayerTab } from "./prayer-tab";
import type { SideTab } from "./side-panel-layout";
import { SpellFilters } from "./spell-filters";
import type { BookOwner } from "./spellbook-layout";
import { SpellbookTab } from "./spellbook-tab";

/** Where the open tab sits and what its options depend on besides the click. */
export interface TabContext {
  /** The open tab's top-left. */
  readonly content: Point;
  readonly owner: BookOwner;
  /** How far down the emotes tab is scrolled, in pixels. */
  readonly emoteScroll: number;
}

/** The side panel's tabs other than the inventory: the ones that keep state, and the options under a point in each. */
export class TabContents {
  readonly spellbook: SpellbookTab;
  readonly prayer: PrayerTab;

  constructor(assets: GuiAssets, storage: Storage | null) {
    const filterSets = {
      healer: new SpellFilters(storage, "ba-sim.spell-filters.healer", ["combat", "teleport"]),
      others: new SpellFilters(storage, "ba-sim.spell-filters.others"),
    };
    this.spellbook = new SpellbookTab(filterSets, assets.fonts.plain11);
    this.prayer = new PrayerTab(assets.fonts);
  }

  optionsAt(
    tab: Exclude<SideTab, "inventory">,
    point: Point,
    { game, seat, player, clicks }: InterfaceClick,
    { content, owner, emoteScroll }: TabContext,
  ): MenuOption[] {
    switch (tab) {
      case "spellbook":
        return this.spellbook.optionsAt(content, point, owner);
      case "prayer":
        return this.prayer.optionsAt(content, point, litPrayers(clicks));
      case "equipment":
        return equipmentOptionsAt(content, point, {
          equipment: player.equipment,
          fixed: fixedGear(seat, game.options),
        });
      case "combat":
        return combatOptionsAt(content, point, player);
      case "account":
        return accountOptionsAt(content, point);
      case "emotes": {
        const emote = emoteAt(content, point, emoteScroll);
        return emote === null ? [] : emoteOptions(emote);
      }
    }
  }
}
