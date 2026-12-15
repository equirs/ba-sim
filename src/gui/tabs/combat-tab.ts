import type { Point } from "../../render/camera";
import type { AttackStyle } from "../../sim/wave/calls";
import type { Command } from "../../sim/commands/commands";
import { calledStyleOf, categoryOf, isRanged, stylesOf, WEAPONS, type WeaponStyle } from "../../sim/combat/weapons";
import { ITEM_NAMES, type WeaponKind } from "../../sim/items/items";
import type { Player } from "../../sim/player/player";
import { PLAYER_COMBAT_LEVEL } from "../../ui/combat-level";
import type { MenuOption } from "../../ui/menus/menu-options";
import type { BitmapFont } from "../bitmap-font";
import { drawOptionsButton, type GuiCanvas } from "../gui-canvas";
import type { Rect } from "./side-panel-layout";
import { COMBAT_SPRITES, FILTER_BUTTON_SPRITES } from "../sprites";

const ORANGE = "#ff981f";
// BA Minigame's default attack style color
const CALLED_GREEN = "#00ff00";
// the texts above and below the buttons (593.3, 593.4, 593.5). The sim's weapon names all fit the title on one line
const TITLE: Rect = { x: 20, y: 0, width: 169, height: 30 };
const LEVEL: Rect = { x: 20, y: 26, width: 169, height: 12 };
const CATEGORY: Rect = { x: 0, y: 231, width: 190, height: 28 };
// the style buttons' places as client script 7593 lays them out, filled in order
const BUTTON_PLACES: readonly Point[] = [
  { x: 20, y: 45 },
  { x: 99, y: 45 },
  { x: 20, y: 99 },
  { x: 99, y: 99 },
];
const BUTTON = { width: 71, height: 47 };
const ICON_AT: Point = { x: 18, y: 5 };
const LABEL: Rect = { x: 1, y: 30, width: 68, height: 13 };
// the auto retaliate button (593.32), which stays off in the sim, with its icon and two lines of text
const RETALIATE: Rect = { x: 20, y: 153, width: 150, height: 44 };
const RETALIATE_ICON_AT: Point = { x: 7, y: 3 };
const RETALIATE_TEXT: Rect = { x: 36, y: 1, width: 112, height: 42 };
// the spec bar (593.41 to 593.46): a button holding the bar and its border, with the text across the button
const SPEC: Rect = { x: 20, y: 204, width: 150, height: 28 };
const SPEC_BAR: Rect = { x: 2, y: 8, width: 146, height: 12 };
const SPEC_BORDER: Rect = { x: 2, y: 7, width: 146, height: 14 };
const SPEC_COLORS = { empty: "#730606", ready: "#397d3b", short: "#00326b", border: "#2c2a23" };
// client script 187 writes the text yellow while the spec is lit
const SPEC_TEXT = { lit: "#ffff00", dark: "#000010" };

const STYLE_ICONS: Record<WeaponKind, readonly (number | null)[]> = {
  "3rd-age-bow": bowIcons(),
  "venator-bow": bowIcons(),
  "dark-bow": bowIcons(),
  "magic-shortbow-i": bowIcons(),
  "scorching-bow": bowIcons(),
  "toxic-blowpipe": [COMBAT_SPRITES.thrownAccurate, COMBAT_SPRITES.thrownRapid, null, COMBAT_SPRITES.thrownLongrange],
  "dragon-claws": clawIcons(),
  "burning-claws": clawIcons(),
};
const UNARMED_ICONS = [COMBAT_SPRITES.unarmedPunch, COMBAT_SPRITES.unarmedKick, null, COMBAT_SPRITES.unarmedBlock];
const UNARMED = "Unarmed";

function bowIcons(): readonly (number | null)[] {
  return [COMBAT_SPRITES.bowAccurate, COMBAT_SPRITES.bowRapid, null, COMBAT_SPRITES.bowLongrange];
}

function clawIcons(): readonly (number | null)[] {
  return [COMBAT_SPRITES.clawsChop, COMBAT_SPRITES.clawsSlash, COMBAT_SPRITES.clawsLunge, COMBAT_SPRITES.clawsBlock];
}

/** A style button where the tab places it, by the button it stands for. */
interface PlacedButton extends Rect {
  readonly button: number;
  readonly style: WeaponStyle;
  readonly icon: number;
}

/**
 * Draws the combat options tab for the weapon worn, or for no weapon: its name, the player's combat level, its style
 * buttons, auto retaliate, its spec bar and its category. A melee button that answers the called style has green text,
 * as BA Minigame draws it. Ranged buttons answer no call.
 */
export function drawCombatTab(
  canvas: GuiCanvas,
  content: Point,
  player: Player,
  { calledStyle: called, attackStyle }: { readonly calledStyle: AttackStyle | null; readonly attackStyle: number },
): void {
  const { ctx, assets } = canvas;
  const weapon = player.equipment.weapon;
  const { plain11, plain12, quill8 } = assets.fonts;
  const at = (box: Rect): Rect => ({ ...box, x: content.x + box.x, y: content.y + box.y });
  drawCentered(ctx, weapon === null ? UNARMED : ITEM_NAMES[weapon], at(TITLE), { font: quill8 });
  drawCentered(ctx, `Combat Lvl: ${PLAYER_COMBAT_LEVEL}`, at(LEVEL), { font: plain11 });
  drawCentered(ctx, `Category: ${categoryOf(weapon)}`, at(CATEGORY), { font: plain11 });
  const picked = stylesOf(weapon)[attackStyle] ?? null;
  const melee = weapon === null || !isRanged(weapon);
  for (const placed of placedButtons(weapon)) {
    const box = at(placed);
    const answers = melee && called !== null && calledStyleOf(placed.style.stance) === called;
    drawButton(canvas, box, placed.style === picked);
    ctx.drawImage(assets.sprites.get(placed.icon)!, box.x + ICON_AT.x, box.y + ICON_AT.y);
    const label = { ...LABEL, x: box.x + LABEL.x, y: box.y + LABEL.y };
    const x = label.x + Math.floor((label.width - plain11.width(placed.style.name)) / 2);
    const color = answers ? CALLED_GREEN : ORANGE;
    plain11.draw(ctx, [{ text: placed.style.name, color }], { x, y: plain11.topBaseline(label.y) });
  }
  const retaliate = at(RETALIATE);
  drawButton(canvas, retaliate, false);
  const icon = assets.sprites.get(COMBAT_SPRITES.autoRetaliate)!;
  ctx.drawImage(icon, retaliate.x + RETALIATE_ICON_AT.x, retaliate.y + RETALIATE_ICON_AT.y);
  const text = { ...RETALIATE_TEXT, x: retaliate.x + RETALIATE_TEXT.x, y: retaliate.y + RETALIATE_TEXT.y };
  drawCentered(ctx, ["Auto Retaliate", "(Off)"], text, { font: plain12 });
  const cost = weapon === null ? null : WEAPONS[weapon].specCost;
  if (cost !== null) {
    drawSpecBar(canvas, at(SPEC), player, cost);
  }
}

/** Returns the style button the latest click picked, else the player's style. */
export function shownAttackStyle(player: Player, clicks: readonly Command[]): number {
  const picks = clicks.flatMap((command) => (command.type === "attack-style" ? [command.button] : []));
  return picks.at(-1) ?? player.attackStyle;
}

/** Returns the option of the style button, auto retaliate or spec bar under the point. Auto retaliate stays off. */
export function combatOptionsAt(content: Point, point: Point, player: Player): MenuOption[] {
  const weapon = player.equipment.weapon;
  const [x, y] = [point.x - content.x, point.y - content.y];
  const within = (box: Rect) => x >= box.x && y >= box.y && x < box.x + box.width && y < box.y + box.height;
  const placed = placedButtons(weapon).find(within);
  if (placed !== undefined) {
    return [{ action: placed.style.name, target: null, command: { type: "attack-style", button: placed.button } }];
  }
  if (within(RETALIATE)) {
    return [{ action: "Auto retaliate", target: null, command: null }];
  }
  if (weapon !== null && WEAPONS[weapon].specCost !== null && within(SPEC)) {
    return [{ action: "Use", target: { name: "Special Attack", kind: "spell" }, command: { type: "toggle-spec" } }];
  }
  return [];
}

// the weapon's buttons, skipping those it lacks, in the tab's places in order
function placedButtons(weapon: WeaponKind | null): PlacedButton[] {
  const icons = weapon === null ? UNARMED_ICONS : STYLE_ICONS[weapon];
  const buttons = stylesOf(weapon).flatMap((style, button) =>
    style === null ? [] : [{ button, style, icon: icons[button]! }],
  );
  return buttons.map((each, i) => ({ ...each, ...BUTTON_PLACES[i]!, ...BUTTON }));
}

function drawButton({ ctx, assets }: GuiCanvas, box: Rect, lit: boolean): void {
  const first = lit ? FILTER_BUTTON_SPRITES.on : FILTER_BUTTON_SPRITES.off;
  drawOptionsButton(ctx, (i) => assets.sprites.get(first + i)!, box);
}

// draws lines centered across and down the box, as widgets with alignment 1/1 place them
function drawCentered(
  ctx: CanvasRenderingContext2D,
  text: string | readonly string[],
  box: Rect,
  { font, color = ORANGE, shadow = true }: { font: BitmapFont; color?: string; shadow?: boolean },
): void {
  const lines = typeof text === "string" ? [text] : text;
  const first = font.middleBaseline(box.y, box.height, lines.length);
  lines.forEach((line, i) => {
    const x = box.x + Math.floor((box.width - font.width(line)) / 2);
    font.draw(ctx, [{ text: line, color }], { x, y: first + i * font.lineHeight }, shadow);
  });
}

function drawSpecBar(canvas: GuiCanvas, box: Rect, player: Player, cost: number): void {
  const { ctx, assets } = canvas;
  const { energy, armed } = player.spec;
  drawButton(canvas, box, false);
  const bar = { ...SPEC_BAR, x: box.x + SPEC_BAR.x, y: box.y + SPEC_BAR.y };
  ctx.fillStyle = SPEC_COLORS.empty;
  ctx.fillRect(bar.x, bar.y, bar.width, bar.height);
  ctx.fillStyle = energy >= cost ? SPEC_COLORS.ready : SPEC_COLORS.short;
  ctx.fillRect(bar.x, bar.y, Math.trunc((bar.width * energy) / 100), bar.height);
  ctx.strokeStyle = SPEC_COLORS.border;
  const border = { x: box.x + SPEC_BORDER.x, y: box.y + SPEC_BORDER.y };
  ctx.strokeRect(border.x + 0.5, border.y + 0.5, SPEC_BORDER.width - 1, SPEC_BORDER.height - 1);
  const color = armed ? SPEC_TEXT.lit : SPEC_TEXT.dark;
  drawCentered(ctx, `Special Attack: ${energy}%`, box, { font: assets.fonts.plain11, color, shadow: false });
}
