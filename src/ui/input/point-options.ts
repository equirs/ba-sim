import { heardItem } from "../../sim/wave/horn-calls";
import type { Point } from "../../render/camera";
import { isNpcSpell, type SelectedSpell } from "../../sim/commands/spells";
import type { ItemKind } from "../../sim/items/items";
import { SEAT_ROLES } from "../../sim/player/scroll-order";
import type { Tile } from "../../sim/tile";
import { attackOptionFor, roleOperates, shiftWalk } from "../menus/click-options";
import { menuOptions, npcSpellOptions, type MenuOption } from "../menus/menu-options";
import type { Used } from "../../gui/replay/replay-steps";
import type { ViewInputParts } from "./input-parts";

// the item or spell chosen to use, which limits the options to its uses
interface Chosen {
  readonly slot: number | null;
  readonly item: ItemKind | null;
  readonly spell: SelectedSpell | null;
}

/** Finds the menu options at points of the view, on the client's interface or in the game under it. */
export class PointOptions {
  constructor(private readonly parts: ViewInputParts) {}

  /** Returns the options at a point with the item chosen to use, or none, e.g. where a replayed click lands. */
  readonly with = (point: Point, used: Used | null, shift: boolean): MenuOption[] => {
    if (used !== null && "spell" in used) {
      return this.at(point, shift, { slot: null, item: null, spell: used.spell });
    }
    return this.at(point, shift, { slot: used?.slot ?? null, item: used?.item ?? null, spell: null });
  };

  /** Returns the options at a point, the left-click one first. */
  at(point: Point, shift: boolean, chosen: Chosen = this.chosen()): MenuOption[] {
    const { timeline, gui } = this.parts;
    if (gui.covers(point)) {
      const options = gui.optionsAt(point, {
        game: timeline.game,
        slots: timeline.shownInventory,
        shift,
        seat: timeline.seat,
        selectedSlot: chosen.slot,
        selectedSpell: chosen.spell,
        player: timeline.player,
        clicks: timeline.pending,
        look: (yaw) => this.parts.views.active.faceYaw(yaw),
      });
      return options;
    }
    const selected = chosen.item;
    const { display } = this.parts;
    const role = SEAT_ROLES[timeline.seat];
    // the client doesn't list the player's own model
    const targets = this.parts.views.active
      .targetsAt(point, timeline.game, { player: timeline.player })
      .filter(
        (target) => target.kind !== "player" || timeline.game.participants[target.index]?.player !== timeline.player,
      );
    const options = menuOptions(timeline.game, targets, this.tileAt(point), {
      viewer: timeline.player,
      selected,
      collapseGroundItems: display.collapseGroundItems,
      calledEgg: display.highlightCalledEgg
        ? heardItem(timeline.game, timeline.player, display.callAlwaysVisible)
        : null,
      healerInfo: display.showHealerMenuInfo ? display : null,
      attackOption: attackOptionFor(role, display.npcAttackOptions),
      canOperate: (target) => roleOperates(role, target),
    });
    if (chosen.spell !== null && isNpcSpell(chosen.spell)) {
      return npcSpellOptions(timeline.game, targets, chosen.spell, {
        healerInfo: display.showHealerMenuInfo ? display : null,
      });
    }
    // alchemy only targets items, so the game view just offers walking
    if (chosen.spell !== null) {
      return options.filter((option) => option.command?.type === "walk");
    }
    return shift ? shiftWalk(options) : options;
  }

  private chosen(): Chosen {
    const { current, spell } = this.parts.selection;
    return { slot: current?.slot ?? null, item: current?.item ?? null, spell };
  }

  /** Returns the tile under the point, unless the client's interface covers it. */
  tileAt(point: Point): Tile | null {
    const { views, gui } = this.parts;
    return gui.covers(point) ? null : views.active.tileAt(point);
  }
}
