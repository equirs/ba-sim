import type { Point } from "../render/camera";
import type { ActorAnchor, OverheadNpc } from "../render/view";
import { Healer } from "../sim/healers/healer";
import type { Hit } from "../sim/hits";
import { drawnNpcs } from "../sim/npc-stacks";
import type { Player } from "../sim/player";
import type { Runner } from "../sim/runners/runner";
import type { GuiCanvas } from "./gui-canvas";
import { SPRITES } from "./sprites";

const CYCLES_PER_TICK = 30;
// from the cache's health bar 0, whose update the server sends with its 30 point scale
const HEALTH_SCALE = 30;
const BAR_CYCLES = 300;
// the client starts its stack of overheads this far below the anchor
const BAR_START = 2;
// from the cache's hitsplats: every splat the sim shows lasts as long and puts its text the same way
const SPLAT_CYCLES = 50;
const SPLAT_TEXT_COLOR = "#ffffff";
const SPLAT_TEXT_OFFSET = 1;
// the client's gap between the sprite and the left of the splat's whole width
const SPLAT_LEFT_GAP = 2;
const SPLAT_ABOVE = 12;
const SPLAT_BASELINE = 15;
// the most hitsplats an actor shows at once, and each one's place from the anchor
const SPLAT_OFFSETS: readonly Point[] = [
  { x: 0, y: 0 },
  { x: 0, y: -20 },
  { x: -15, y: -10 },
  { x: 15, y: -10 },
];
const FOOD_COUNT_COLOR = "#00ff00";
const FOOD_COUNT_ABOVE_BAR = 2;

/** A hitsplat in its place around the actor. */
export interface ShownSplat {
  readonly hit: Hit;
  readonly slot: number;
}

interface Slot {
  readonly hit: Hit;
  readonly endCycle: number;
}

/**
 * Returns the width of a health bar's filled part. The server rounds hitpoints down to the bar's scale, and only an
 * actor at 0 shows an empty bar.
 */
export function healthBarFill(hitpoints: number, maxHitpoints: number, width: number): number {
  const ratio = hitpoints > 0 ? 1 + Math.floor(((HEALTH_SCALE - 1) * hitpoints) / maxHitpoints) : 0;
  const fill = Math.floor((width * ratio) / HEALTH_SCALE);
  return ratio > 0 ? Math.max(fill, 1) : 0;
}

/** Returns the hitsplats showing at the cycle. A hit takes the slot after the last one showing, or else is dropped. */
export function shownSplats(hits: readonly Hit[], cycle: number): ShownSplat[] {
  const slots: Slot[] = [];
  for (const hit of hits) {
    const start = hit.tick * CYCLES_PER_TICK;
    const lastShowing = slots.reduce((last, { endCycle }, slot) => (endCycle > start ? slot : last), -1);
    for (let i = 1; i <= SPLAT_OFFSETS.length; i++) {
      const slot = (lastShowing + i) % SPLAT_OFFSETS.length;
      const taken = slots[slot];
      if (taken === undefined || taken.endCycle <= start) {
        slots[slot] = { hit, endCycle: start + SPLAT_CYCLES };
        break;
      }
    }
  }
  return slots.flatMap(({ hit, endCycle }, slot) => (endCycle > cycle ? [{ hit, slot }] : []));
}

/**
 * Returns a hit's splat sprite. Damage the viewer dealt shows the client's own splat (types 12 and 16), and anyone
 * else's the other players' one (13 and 17). Food and green eggs show poison (type 65).
 */
export function splatSprite({ style, by, amount }: Hit, viewer: Player): number {
  if (style === "poison") {
    return SPRITES.poisonHitsplat;
  }
  const own = by === viewer;
  if (amount === 0) {
    return own ? SPRITES.blockHitsplat : SPRITES.othersBlockHitsplat;
  }
  return own ? SPRITES.damageHitsplat : SPRITES.othersDamageHitsplat;
}

/** Draws the health bars and hitsplats of the penance in sight, at a time in ticks, as the viewer's client shows them. */
export function drawNpcOverheads(
  canvas: GuiCanvas,
  anchors: ReadonlyMap<OverheadNpc, ActorAnchor>,
  { ticks, viewer }: { readonly ticks: number; readonly viewer: Player },
): void {
  const cycle = ticks * CYCLES_PER_TICK;
  anchors.forEach((anchor, npc) => {
    const hit = npc.hits.at(-1);
    if (hit !== undefined && cycle < hit.tick * CYCLES_PER_TICK + BAR_CYCLES) {
      drawHealthBar(canvas, anchor.head, hit.hitpoints, npc.maxHitpoints);
    }
    shownSplats(npc.hits, cycle).forEach((splat) => drawSplat(canvas, anchor.middle, splat, viewer));
  });
}

/** Draws each healer's count of eaten food above its health bar's place. A stack shows only its drawn healer's count. */
export function drawFoodCounts(
  canvas: GuiCanvas,
  anchors: ReadonlyMap<OverheadNpc, ActorAnchor>,
  npcOrder: readonly (Runner | Healer)[],
): void {
  const drawn = new Set(drawnNpcs(npcOrder));
  anchors.forEach((anchor, healer) => {
    if (healer instanceof Healer && healer.foodsEaten > 0 && drawn.has(healer)) {
      drawFoodCount(canvas, anchor.head, healer.foodsEaten);
    }
  });
}

function drawFoodCount({ ctx, assets }: GuiCanvas, head: Point, count: number): void {
  const font = assets.fonts.plain11;
  const text = String(count);
  const barHeight = assets.sprites.get(SPRITES.healthBarFull)!.height;
  const x = Math.round(head.x) - (font.width(text) >> 1);
  const y = Math.round(head.y) + BAR_START - barHeight - FOOD_COUNT_ABOVE_BAR;
  font.draw(ctx, [{ text, color: FOOD_COUNT_COLOR }], { x, y });
}

function drawHealthBar({ ctx, assets }: GuiCanvas, head: Point, hitpoints: number, maxHitpoints: number): void {
  const empty = assets.sprites.get(SPRITES.healthBarEmpty)!;
  const full = assets.sprites.get(SPRITES.healthBarFull)!;
  const x = Math.round(head.x) - (full.width >> 1);
  const y = Math.round(head.y) + BAR_START - full.height;
  const fill = healthBarFill(hitpoints, maxHitpoints, full.width);
  ctx.drawImage(empty, x, y);
  if (fill > 0) {
    ctx.drawImage(full, 0, 0, fill, full.height, x, y, fill, full.height);
  }
}

function drawSplat({ ctx, assets }: GuiCanvas, middle: Point, { hit, slot }: ShownSplat, viewer: Player): void {
  const sprite = assets.sprites.get(splatSprite(hit, viewer))!;
  const offset = SPLAT_OFFSETS[slot]!;
  const font = assets.fonts.plain11;
  const text = String(hit.amount);
  const left = Math.round(middle.x) + offset.x - ((sprite.width + SPLAT_LEFT_GAP) >> 1) + SPLAT_LEFT_GAP;
  const top = Math.round(middle.y) + offset.y - SPLAT_ABOVE;
  ctx.drawImage(sprite, left, top);
  const textX = left + Math.trunc((sprite.width - font.width(text)) / 2);
  font.draw(ctx, [{ text, color: SPLAT_TEXT_COLOR }], { x: textX, y: top + SPLAT_BASELINE + SPLAT_TEXT_OFFSET });
}
