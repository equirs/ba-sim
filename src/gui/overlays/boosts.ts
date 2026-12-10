import type { Point } from "../../render/camera";
import { combatLevels, LEVEL } from "../../sim/combat/rolls";
import { boostingPotions } from "../../sim/items/potions";
import type { Player } from "../../sim/player/player";
import type { BitmapFont } from "../bitmap-font";
import type { GuiAssets } from "../gui-assets";
import type { GuiCanvas, Size } from "../gui-canvas";
import type { InfoBox } from "./infoboxes";
import { LINE_HEIGHT } from "./overlay-panel";

/** The skills a potion in the sim boosts, in RuneLite's skill order, which Boosts Information lists them in. */
export const BOOSTED_SKILLS = ["attack", "defence", "strength", "ranged"] as const;
type BoostedSkill = (typeof BOOSTED_SKILLS)[number];

// a level above the real one, past the plugin's default threshold of 0
const BOOSTED = "#00ff00";
const OUTLINE = "#000000";
// the compact display's gap after an icon, its right-justified text's width, and the gap between rows
const COMPACT = { padding: 2, textWidth: 22, rowGap: 1 } as const;

/** A skill whose level differs from the real one. */
export interface Boost {
  readonly skill: BoostedSkill;
  readonly level: number;
}

/** Returns the player's boosted skills on the tick, in RuneLite's skill order. */
export function boostsOf(player: Player, tick: number): Boost[] {
  const levels = combatLevels(boostingPotions(player, tick));
  return BOOSTED_SKILLS.map((skill) => ({ skill, level: levels[skill] })).filter(({ level }) => level !== LEVEL);
}

/** Returns Boosts Information's infoboxes: each boosted skill's icon with its level. */
export function boostInfoBoxes(assets: GuiAssets, boosts: readonly Boost[]): InfoBox[] {
  return boosts.flatMap(({ skill, level }) => {
    const image = assets.skillIcons.get(skill);
    return image === undefined ? [] : [{ image, text: String(level), color: BOOSTED }];
  });
}

/**
 * Draws Boosts Information's compact display from the point: a small skill icon and the boosted level beside it in
 * outlined text for each boost. Returns its size, or null with no boosts.
 */
export function drawCompactBoosts({ ctx, assets }: GuiCanvas, boosts: readonly Boost[], at: Point): Size | null {
  const font = assets.fonts.plain12;
  let y = at.y;
  let width = 0;
  for (const { skill, level } of boosts) {
    const icon = assets.skillIcons.get(`${skill}-small`);
    if (icon === undefined) {
      continue;
    }
    ctx.drawImage(icon, at.x, y);
    const text = String(level);
    const x = at.x + icon.width + COMPACT.padding + COMPACT.textWidth - font.width(text);
    drawOutlined(ctx, font, { text, color: BOOSTED }, { x, y: y + LINE_HEIGHT });
    y += Math.max(icon.height, LINE_HEIGHT) + COMPACT.rowGap;
    width = Math.max(width, icon.width + COMPACT.padding + COMPACT.textWidth);
  }
  return y === at.y ? null : { width, height: y - at.y };
}

// RuneLite's outlined text: black a pixel off on each side, then the text
function drawOutlined(
  ctx: CanvasRenderingContext2D,
  font: BitmapFont,
  run: { readonly text: string; readonly color: string },
  { x, y }: Point,
): void {
  const outline = [{ text: run.text, color: OUTLINE }];
  for (const [dx, dy] of [
    [0, 1],
    [0, -1],
    [1, 0],
    [-1, 0],
  ] as const) {
    font.draw(ctx, outline, { x: x + dx, y: y + dy }, false);
  }
  font.draw(ctx, [run], { x, y }, false);
}
