import type { Point } from "../../render/camera";
import type { DisplayOptions } from "../../render/view";
import { WEAPONS } from "../../sim/combat/weapons";
import type { Role } from "../../sim/game";
import type { Player } from "../../sim/player/player";
import type { MenuOption } from "../../ui/menus/menu-options";
import type { GuiCanvas, Size } from "../gui-canvas";
import type { Rect } from "../tabs/side-panel-layout";
import { ORB_SPRITES } from "../sprites";

export type OrbName = "hitpoints" | "prayer" | "run" | "spec";

// interface 160 as the classic layout mounts it (161.33): 10 down in the minimap's container against the right edge
const ORIGIN = { right: 211, y: 10 };
// each orb's corner (160.7, 160.18, 160.26, 160.34), in the order the client draws them
const CORNERS: Readonly<Record<OrbName, Point>> = {
  hitpoints: { x: 0, y: 37 },
  prayer: { x: 0, y: 71 },
  run: { x: 10, y: 103 },
  spec: { x: 32, y: 128 },
};
const FRAME = { width: 57, height: 34 };
// the box that takes the orb's clicks, and the spec orb's, which sits a pixel lower
const CLICKS: Rect = { x: 3, y: 5, width: 50, height: 26 };
const SPEC_CLICKS: Rect = { x: 3, y: 6, width: 50, height: 25 };
const TEXT = { x: 4, y: 16, width: 23, height: 13 };
const GLOBE = { x: 27, y: 4, size: 26 };
// the fills' transparency out of 255, and the spec orb's without a special attack (script 2792)
const FILL_TRANSPARENCY = 25;
const DISABLED_TRANSPARENCY = 50;
// the sim has no prayer or run energy, so those orbs show full
const STAND_IN_VALUES = { prayer: 99, run: 100 };
const SPEC_NAME = { name: "Special Attack", kind: "spell", color: "#ff9040" } as const;
const QUICK_PRAYERS = { name: "Quick-prayers", kind: "spell", color: "#ffffff" } as const;

/** What an orb shows: its value out of its max, its fill and icon sprites, and whether it reacts to the pointer. */
interface OrbState {
  readonly value: number;
  readonly max: number;
  readonly fill: number;
  readonly icon: number;
  readonly transparency: number;
  readonly active: boolean;
}

/** The Orb Hider plugin's settings: when it hides orbs, and which ones. */
export type OrbHiding = Pick<
  DisplayOptions,
  "hideOrbs" | "hideHitpointsOrb" | "hidePrayerOrb" | "hideRunOrb" | "hideSpecOrb" | "hideXpOrb"
>;

/** Returns the orbs shown for the role, as Orb Hider leaves them. */
export function shownOrbs(hiding: OrbHiding, role: Role | null): OrbName[] {
  const hides = hidesFor(hiding, role);
  const hidden: Readonly<Record<OrbName, boolean>> = {
    hitpoints: hiding.hideHitpointsOrb,
    prayer: hiding.hidePrayerOrb,
    run: hiding.hideRunOrb,
    spec: hiding.hideSpecOrb,
  };
  return (Object.keys(CORNERS) as OrbName[]).filter((orb) => !hides || !hidden[orb]);
}

/** Returns whether Orb Hider leaves the XP orb shown for the role. */
export function showsXpOrb(hiding: OrbHiding, role: Role | null): boolean {
  return !hidesFor(hiding, role) || !hiding.hideXpOrb;
}

// whether Orb Hider hides its checked orbs from the role
function hidesFor(hiding: OrbHiding, role: Role | null): boolean {
  return hiding.hideOrbs === "all" || (hiding.hideOrbs === "non-attacker" && role !== "attacker");
}

/** Returns a rect of interface 160, given from its top-left, in the view. */
export function orbsRect(view: Size, rect: Rect): Rect {
  return { ...rect, x: view.width - ORIGIN.right + rect.x, y: ORIGIN.y + rect.y };
}

/** Returns whether the point is in the rect. */
export function within(point: Point, rect: Rect): boolean {
  return point.x >= rect.x && point.y >= rect.y && point.x < rect.x + rect.width && point.y < rect.y + rect.height;
}

/** Returns whether a shown orb's frame covers the point, which keeps clicks from the game view. */
export function orbsCover(view: Size, point: Point, shown: readonly OrbName[]): boolean {
  return shown.some((orb) => within(point, orbRect(view, orb, { x: 0, y: 0, ...FRAME })));
}

/**
 * Draws the shown orbs as client scripts 446, 82, 447 and 2069 fill them in. Each one's text and the empty part of its
 * globe show its value (script 449). A hovered orb with options lights its frame.
 */
export function drawOrbs(canvas: GuiCanvas, player: Player, shown: readonly OrbName[], pointer: Point | null): void {
  for (const orb of shown) {
    const state = orbState(orb, player);
    const hovered = state.active && pointer !== null && within(pointer, clickRect(canvas.view, orb));
    drawOrb(canvas, orbRect(canvas.view, orb, { x: 0, y: 0, ...FRAME }), state, hovered);
  }
}

/** Returns the options of the shown orb under the point. */
export function orbOptionsAt(view: Size, point: Point, player: Player, shown: readonly OrbName[]): MenuOption[] {
  const orb = shown.find((each) => orbState(each, player).active && within(point, clickRect(view, each)));
  switch (orb) {
    case "prayer":
      return [
        { action: "Activate", target: QUICK_PRAYERS, command: null },
        { action: "Setup", target: QUICK_PRAYERS, command: null },
      ];
    case "run":
      return [{ action: "Toggle Run", target: null, command: { type: "toggle-run" } }];
    case "spec":
      return [
        { action: player.spec.armed ? "Deactivate" : "Use", target: SPEC_NAME, command: { type: "toggle-spec" } },
      ];
    default:
      return [];
  }
}

// the hitpoints orb only takes clicks while poisoned, and its Cure option isn't built
function orbState(orb: OrbName, player: Player): OrbState {
  const full = { transparency: FILL_TRANSPARENCY, active: true };
  switch (orb) {
    case "hitpoints": {
      const { hitpoints, maxHitpoints, poison } = player.health;
      return {
        ...full,
        value: hitpoints,
        max: maxHitpoints,
        fill: poison.active ? ORB_SPRITES.poisonedHitpointsFill : ORB_SPRITES.hitpointsFill,
        icon: ORB_SPRITES.hitpoints,
        active: false,
      };
    }
    case "prayer": {
      const value = STAND_IN_VALUES.prayer;
      return { ...full, value, max: value, fill: ORB_SPRITES.prayerFill, icon: ORB_SPRITES.prayer };
    }
    case "run": {
      const running = player.running;
      const fill = running ? ORB_SPRITES.runFill : ORB_SPRITES.walkFill;
      const icon = running ? ORB_SPRITES.run : ORB_SPRITES.walk;
      return { ...full, value: STAND_IN_VALUES.run, max: STAND_IN_VALUES.run, fill, icon };
    }
    case "spec":
      return specState(player);
  }
}

function specState(player: Player): OrbState {
  const weapon = player.equipment.weapon;
  const value = { value: player.spec.energy, max: 100, icon: ORB_SPRITES.spec };
  if (weapon === null || WEAPONS[weapon].specCost === null) {
    return { ...value, fill: ORB_SPRITES.walkFill, transparency: DISABLED_TRANSPARENCY, active: false };
  }
  const fill = player.spec.armed ? ORB_SPRITES.specLitFill : ORB_SPRITES.specFill;
  return { ...value, fill, transparency: FILL_TRANSPARENCY, active: true };
}

function drawOrb({ ctx, assets }: GuiCanvas, frame: Rect, state: OrbState, hovered: boolean): void {
  const sprite = (id: number) => assets.sprites.get(id)!;
  ctx.drawImage(sprite(hovered ? ORB_SPRITES.frameHovered : ORB_SPRITES.frame), frame.x, frame.y);
  const font = assets.fonts.plain11;
  const text = String(Math.max(state.value, 0));
  font.draw(ctx, [{ text, color: valueColor(state.value, state.max) }], {
    x: frame.x + TEXT.x + Math.floor((TEXT.width - font.width(text)) / 2),
    y: font.middleBaseline(frame.y + TEXT.y, TEXT.height),
  });
  const [x, y] = [frame.x + GLOBE.x, frame.y + GLOBE.y];
  ctx.globalAlpha = 1 - state.transparency / 255;
  ctx.drawImage(sprite(state.fill), x, y);
  ctx.globalAlpha = 1;
  // the empty part covers the globe's top, as tall as the share missing
  const empty = Math.trunc((GLOBE.size * (state.max - Math.min(state.value, state.max))) / state.max);
  if (empty > 0) {
    ctx.drawImage(sprite(ORB_SPRITES.empty), 0, 0, GLOBE.size, empty, x, y, GLOBE.size, empty);
  }
  ctx.drawImage(sprite(state.icon), x, y);
}

/** Returns an orb's text color: green when full, through yellow at half, to red when empty (script 449). */
export function valueColor(value: number, max: number): string {
  const half = Math.trunc(max / 2);
  if (half <= 0) {
    return value >= max ? "#00ff00" : "#ff0000";
  }
  const [red, green] =
    value > half ? [255 - Math.trunc((255 * (value - half)) / half), 255] : [255, Math.trunc((value * 255) / half)];
  return `#${hex(red)}${hex(green)}00`;
}

function hex(channel: number): string {
  return Math.min(Math.max(channel, 0), 255).toString(16).padStart(2, "0");
}

function clickRect(view: Size, orb: OrbName): Rect {
  return orbRect(view, orb, orb === "spec" ? SPEC_CLICKS : CLICKS);
}

function orbRect(view: Size, orb: OrbName, part: Rect): Rect {
  const corner = CORNERS[orb];
  return orbsRect(view, { ...part, x: corner.x + part.x, y: corner.y + part.y });
}
