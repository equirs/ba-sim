import type { Point } from "../../render/camera";
import type { Role } from "../../sim/game";
import type { Player } from "../../sim/player/player";
import type { MenuOption } from "../../ui/menus/menu-options";
import type { GuiCanvas, Size } from "../gui-canvas";
import { drawOrbs, orbOptionsAt, orbsCover, shownOrbs, showsXpOrb, type OrbHiding, type OrbName } from "./minimap-orbs";
import { drawXpOrb, XpDrops, xpOrbCovers, xpOrbOptions } from "./xp-orb";

/** The minimap's orbs, the XP orb among them, as Orb Hider leaves them. Clicks go to those the last frame drew. */
export class Orbs {
  readonly xpDrops: XpDrops;
  private shown: readonly OrbName[] = [];
  private xpShown = false;

  constructor(storage: Storage | null) {
    this.xpDrops = new XpDrops(storage);
  }

  /** Draws the orbs Orb Hider leaves, the XP orb only with the minimap's art (`withXpOrb`). */
  draw(
    canvas: GuiCanvas,
    player: Player,
    { hiding, role, withXpOrb }: { hiding: OrbHiding; role: Role; withXpOrb: boolean },
    pointer: Point | null,
  ) {
    this.xpShown = withXpOrb && showsXpOrb(hiding, role);
    if (this.xpShown) {
      drawXpOrb(canvas, this.xpDrops.shown, pointer);
    }
    this.shown = shownOrbs(hiding, role);
    drawOrbs(canvas, player, this.shown, pointer);
  }

  /** Returns whether a shown orb covers the point, which keeps clicks from the game view. */
  covers(view: Size, point: Point): boolean {
    return (this.xpShown && xpOrbCovers(view, point)) || orbsCover(view, point, this.shown);
  }

  /** Returns the options of the shown orb under the point, or null off the orbs. */
  optionsAt(view: Size, point: Point, player: Player): MenuOption[] | null {
    if (this.xpShown && xpOrbCovers(view, point)) {
      return xpOrbOptions(this.xpDrops);
    }
    return orbsCover(view, point, this.shown) ? orbOptionsAt(view, point, player, this.shown) : null;
  }
}
