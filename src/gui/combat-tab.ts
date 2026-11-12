import type { Point } from "../render/camera";
import type { AttackStyle } from "../sim/calls";
import { calledStyleOf, isRanged, styleOf, WEAPONS } from "../sim/combat/weapons";
import { ITEM_NAMES, type WeaponKind } from "../sim/items";
import type { Player } from "../sim/player";
import type { MenuOption } from "../ui/menu-options";
import { drawOptionsButton, type GuiCanvas } from "./gui-canvas";
import type { Rect } from "./side-panel-layout";
import { COMBAT_SPRITES, FILTER_BUTTON_SPRITES } from "./sprites";

const ORANGE = "#ff981f";
// BA Minigame's default attack style color
const CALLED_GREEN = "#00ff00";
// the style buttons' places (593.6, 593.10, 593.14, 593.18), which client script 420 fills in order
const BUTTON_PLACES: readonly Point[] = [
  { x: 20, y: 46 },
  { x: 102, y: 46 },
  { x: 20, y: 99 },
  { x: 102, y: 99 },
];
const BUTTON = { width: 68, height: 47, iconY: 5, textTop: 30, textHeight: 13 };
const ICON = { width: 34, height: 24 };
const TITLE = { y: 2, height: 28 };
// the spec bar (593.38 and its children), centered in the tab
const SPEC = { x: 10, y: 200, width: 170, height: 28, barX: 23, barHeight: 12, borderHeight: 14 };
const SPEC_COLORS = { empty: "#730606", ready: "#397d3b", short: "#00326b", border: "#2c2a23" };
// client script 187 writes the text yellow while the spec is lit
const SPEC_TEXT = { lit: "#ffff00", dark: "#000010" };

const STYLE_ICONS: Record<WeaponKind, readonly (number | null)[]> = {
  "3rd-age-bow": bowIcons(),
  "venator-bow": bowIcons(),
  "dark-bow": bowIcons(),
  "magic-shortbow-i": bowIcons(),
  "toxic-blowpipe": [COMBAT_SPRITES.thrownAccurate, COMBAT_SPRITES.thrownRapid, null, COMBAT_SPRITES.thrownLongrange],
  "dragon-claws": [
    COMBAT_SPRITES.clawsChop,
    COMBAT_SPRITES.clawsSlash,
    COMBAT_SPRITES.clawsLunge,
    COMBAT_SPRITES.clawsBlock,
  ],
};

function bowIcons(): readonly (number | null)[] {
  return [COMBAT_SPRITES.bowAccurate, COMBAT_SPRITES.bowRapid, null, COMBAT_SPRITES.bowLongrange];
}

/** A style button where the tab places it, by the button it stands for. */
interface PlacedButton extends Rect {
  readonly button: number;
  readonly name: string;
  readonly icon: number;
}

/**
 * Draws the combat options tab for the weapon worn: its name, its style buttons and its spec bar. A melee button that
 * answers the called style has green text, as BA Minigame draws it. Ranged buttons answer no call.
 */
export function drawCombatTab(canvas: GuiCanvas, content: Point, player: Player, called: AttackStyle | null): void {
  const { ctx, assets } = canvas;
  const weapon = player.equipment.weapon;
  if (weapon === null) {
    return;
  }
  const font = assets.fonts.plain11;
  const title = ITEM_NAMES[weapon];
  const titleX = content.x + Math.floor((190 - font.width(title)) / 2);
  font.draw(ctx, [{ text: title, color: ORANGE }], {
    x: titleX,
    y: font.middleBaseline(content.y + TITLE.y, TITLE.height),
  });
  const picked = styleOf(weapon, player.attackStyle);
  for (const placed of placedButtons(weapon)) {
    const box = { ...placed, x: content.x + placed.x, y: content.y + placed.y };
    const style = WEAPONS[weapon].styles[placed.button]!;
    const lit = style === picked;
    const answers = !isRanged(weapon) && called !== null && calledStyleOf(style.stance) === called;
    const first = lit ? FILTER_BUTTON_SPRITES.on : FILTER_BUTTON_SPRITES.off;
    drawOptionsButton(ctx, (i) => assets.sprites.get(first + i)!, box);
    ctx.drawImage(assets.sprites.get(placed.icon)!, box.x + (BUTTON.width - ICON.width) / 2, box.y + BUTTON.iconY);
    const textX = box.x + Math.floor((BUTTON.width - font.width(placed.name)) / 2);
    font.draw(ctx, [{ text: placed.name, color: answers ? CALLED_GREEN : ORANGE }], {
      x: textX,
      y: font.middleBaseline(box.y + BUTTON.textTop, BUTTON.textHeight),
    });
  }
  if (WEAPONS[weapon].specCost !== null) {
    drawSpecBar(canvas, { x: content.x + SPEC.x, y: content.y + SPEC.y }, player, WEAPONS[weapon].specCost);
  }
}

/** Returns the option of the style button or spec bar under the point. */
export function combatOptionsAt(content: Point, point: Point, player: Player): MenuOption[] {
  const weapon = player.equipment.weapon;
  if (weapon === null) {
    return [];
  }
  const [x, y] = [point.x - content.x, point.y - content.y];
  const within = (box: Rect) => x >= box.x && y >= box.y && x < box.x + box.width && y < box.y + box.height;
  const placed = placedButtons(weapon).find(within);
  if (placed !== undefined) {
    return [{ action: placed.name, target: null, command: { type: "attack-style", button: placed.button } }];
  }
  if (WEAPONS[weapon].specCost !== null && within(SPEC)) {
    return [{ action: "Use", target: { name: "Special Attack", kind: "spell" }, command: { type: "toggle-spec" } }];
  }
  return [];
}

// the weapon's buttons, skipping those it lacks, in the tab's places in order
function placedButtons(weapon: WeaponKind): PlacedButton[] {
  const { styles } = WEAPONS[weapon];
  const buttons = styles.flatMap((style, button) =>
    style === null ? [] : [{ button, name: style.name, icon: STYLE_ICONS[weapon][button]! }],
  );
  return buttons.map((each, i) => ({ ...each, ...BUTTON_PLACES[i]!, width: BUTTON.width, height: BUTTON.height }));
}

function drawSpecBar({ ctx, assets }: GuiCanvas, at: Point, player: Player, cost: number): void {
  const { energy, armed } = player.spec;
  ctx.drawImage(assets.sprites.get(COMBAT_SPRITES.specFrame)!, at.x, at.y);
  ctx.drawImage(assets.sprites.get(COMBAT_SPRITES.specIcon)!, at.x + 1, at.y + 1);
  const barWidth = SPEC.width - SPEC.barX - 2;
  const bar = { x: at.x + SPEC.barX, y: at.y + (SPEC.height - SPEC.barHeight) / 2 };
  ctx.fillStyle = SPEC_COLORS.empty;
  ctx.fillRect(bar.x, bar.y, barWidth, SPEC.barHeight);
  ctx.fillStyle = energy >= cost ? SPEC_COLORS.ready : SPEC_COLORS.short;
  ctx.fillRect(bar.x, bar.y, Math.round((barWidth * energy) / 100), SPEC.barHeight);
  ctx.strokeStyle = SPEC_COLORS.border;
  ctx.strokeRect(bar.x + 0.5, at.y + (SPEC.height - SPEC.borderHeight) / 2 + 0.5, barWidth - 1, SPEC.borderHeight - 1);
  const font = assets.fonts.plain11;
  const text = `Special Attack: ${energy}%`;
  const x = bar.x + Math.floor((barWidth - font.width(text)) / 2);
  font.draw(
    ctx,
    [{ text, color: armed ? SPEC_TEXT.lit : SPEC_TEXT.dark }],
    { x, y: font.middleBaseline(at.y, SPEC.height) },
    false,
  );
}
