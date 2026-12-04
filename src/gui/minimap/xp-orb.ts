import type { Point } from "../../render/camera";
import type { MenuOption } from "../../ui/menus/menu-options";
import type { GuiCanvas, Size } from "../gui-canvas";
import { orbsRect, within } from "./minimap-orbs";
import { XP_ORB_SPRITES } from "../sprites";

// the XP drops orb (160.6) in interface 160, which is its own click box
const XP_ORB = { x: 0, y: 17, width: 27, height: 27 };
const TARGET = { name: "XP drops", kind: "spell", color: "#ff9040" } as const;
const STORAGE_KEY = "ba-sim.xp-drops";

/**
 * Whether XP drops show (varbit 4702), which the XP orb toggles and which moves the BA widget down for the XP bar. It
 * stays in local storage, as the game keeps it on the account.
 */
export class XpDrops {
  shown: boolean;

  constructor(private readonly storage: Storage | null) {
    this.shown = read(storage) === "true";
  }

  toggle(): void {
    this.shown = !this.shown;
    try {
      this.storage?.setItem(STORAGE_KEY, String(this.shown));
    } catch {
      // storage can be full or blocked; the setting still holds for this visit
    }
  }
}

/** Draws the XP orb, lit while XP drops show, and in its hovered sprite under the pointer (script 1042). */
export function drawXpOrb({ ctx, assets, view }: GuiCanvas, shown: boolean, pointer: Point | null): void {
  const rect = orbsRect(view, XP_ORB);
  const hovered = pointer !== null && within(pointer, rect);
  const sprite = shown
    ? hovered
      ? XP_ORB_SPRITES.onHovered
      : XP_ORB_SPRITES.on
    : hovered
      ? XP_ORB_SPRITES.offHovered
      : XP_ORB_SPRITES.off;
  ctx.drawImage(assets.sprites.get(sprite)!, rect.x, rect.y);
}

/** Returns whether the XP orb covers the point. */
export function xpOrbCovers(view: Size, point: Point): boolean {
  return within(point, orbsRect(view, XP_ORB));
}

/** Returns the XP orb's options: Show or Hide, which toggles the XP drops, and Setup, whose interface isn't built. */
export function xpOrbOptions(drops: XpDrops): MenuOption[] {
  return [
    { action: drops.shown ? "Hide" : "Show", target: TARGET, command: null, act: () => drops.toggle() },
    { action: "Setup", target: TARGET, command: null },
  ];
}

function read(storage: Storage | null): string | null {
  try {
    return storage?.getItem(STORAGE_KEY) ?? null;
  } catch {
    return null;
  }
}
