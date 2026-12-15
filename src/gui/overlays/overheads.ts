import type { Point } from "../../render/camera";
import { poisonRuns, spaced, type HealerInfoOptions } from "../../render/healer-info";
import type { ActorAnchor, OverheadNpc } from "../../render/view";
import { Healer } from "../../sim/penance/healers/healer";
import { HEALTH_SCALE, healthRatio, type Hit } from "../../sim/penance/hits";
import { drawnNpcs } from "../../render/npc-stacks";
import type { Player } from "../../sim/player/player";
import type { Runner } from "../../sim/penance/runners/runner";
import type { GuiCanvas } from "../gui-canvas";
import { SPRITES } from "../sprites";
import type { TextRun } from "../../render/text-run";

const CYCLES_PER_TICK = 30;
const BAR_CYCLES = 300;
// the client starts its stack of overheads this far below the anchor
const BAR_START = 2;
// from the cache's hitsplats: every splat the sim shows puts its text the same way, and all but a burn's (type 74) last
// as long
const SPLAT_CYCLES = 50;
const BURN_SPLAT_CYCLES = 30;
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
const INFO_ABOVE_BAR = 2;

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
  const ratio = healthRatio(hitpoints, maxHitpoints);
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
        slots[slot] = { hit, endCycle: start + (hit.style === "burn" ? BURN_SPLAT_CYCLES : SPLAT_CYCLES) };
        break;
      }
    }
  }
  return slots.flatMap(({ hit, endCycle }, slot) => (endCycle > cycle ? [{ hit, slot }] : []));
}

/**
 * Returns a hit's splat sprite. Damage the viewer dealt or took shows the client's own splat (types 12 and 16), and
 * anyone else's the other players' one (13 and 17). Food, green eggs and healer poison show poison (type 65), and burns
 * their own (type 74).
 */
export function splatSprite({ style, amount }: Hit, own: boolean): number {
  if (style !== "damage") {
    return style === "poison" ? SPRITES.poisonHitsplat : SPRITES.burnHitsplat;
  }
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
  anchors.forEach((anchor, npc) => {
    drawOverheads(
      canvas,
      anchor,
      { hits: npc.hits, maxHitpoints: npc.maxHitpoints, ticks },
      (hit) => hit.by === viewer,
    );
  });
}

/** Draws the players' health bars and hitsplats. The viewer's own splats show as their own hits. */
export function drawPlayerOverheads(
  canvas: GuiCanvas,
  anchors: ReadonlyMap<Player, ActorAnchor>,
  { ticks, viewer }: { readonly ticks: number; readonly viewer: Player },
): void {
  anchors.forEach((anchor, player) => {
    const { hits, maxHitpoints } = player.health;
    drawOverheads(canvas, anchor, { hits, maxHitpoints, ticks }, () => player === viewer);
  });
}

function drawOverheads(
  canvas: GuiCanvas,
  anchor: ActorAnchor,
  {
    hits,
    maxHitpoints,
    ticks,
  }: { readonly hits: readonly Hit[]; readonly maxHitpoints: number; readonly ticks: number },
  own: (hit: Hit) => boolean,
): void {
  const cycle = ticks * CYCLES_PER_TICK;
  const hit = hits.at(-1);
  if (hit !== undefined && cycle < hit.tick * CYCLES_PER_TICK + BAR_CYCLES) {
    drawHealthBar(canvas, anchor.head, hit.hitpoints, maxHitpoints);
  }
  shownSplats(hits, cycle).forEach((splat) => drawSplat(canvas, anchor.middle, splat, own(splat.hit)));
}

/**
 * Draws each healer's poison count and death time above its health bar's place, by the toggles. A stack shows only its
 * drawn healer's.
 */
export function drawPoisonInfo(
  canvas: GuiCanvas,
  anchors: ReadonlyMap<OverheadNpc, ActorAnchor>,
  { npcOrder, ticks, options }: { npcOrder: readonly (Runner | Healer)[]; ticks: number; options: HealerInfoOptions },
): void {
  const drawn = new Set(drawnNpcs(npcOrder));
  anchors.forEach((anchor, healer) => {
    if (healer instanceof Healer && drawn.has(healer)) {
      drawAboveBar(canvas, anchor.head, spaced(poisonRuns(healer, ticks, options)));
    }
  });
}

function drawAboveBar({ ctx, assets }: GuiCanvas, head: Point, runs: readonly TextRun[]): void {
  if (runs.length === 0) {
    return;
  }
  const font = assets.fonts.plain11;
  const barHeight = assets.sprites.get(SPRITES.healthBarFull)!.height;
  const x = Math.round(head.x) - (font.width(runs.map(({ text }) => text).join("")) >> 1);
  const y = Math.round(head.y) + BAR_START - barHeight - INFO_ABOVE_BAR;
  font.draw(ctx, runs, { x, y });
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

function drawSplat({ ctx, assets }: GuiCanvas, middle: Point, { hit, slot }: ShownSplat, own: boolean): void {
  const sprite = assets.sprites.get(splatSprite(hit, own))!;
  const offset = SPLAT_OFFSETS[slot]!;
  const font = assets.fonts.plain11;
  const text = String(hit.amount);
  const left = Math.round(middle.x) + offset.x - ((sprite.width + SPLAT_LEFT_GAP) >> 1) + SPLAT_LEFT_GAP;
  const top = Math.round(middle.y) + offset.y - SPLAT_ABOVE;
  ctx.drawImage(sprite, left, top);
  const textX = left + Math.trunc((sprite.width - font.width(text)) / 2);
  font.draw(ctx, [{ text, color: SPLAT_TEXT_COLOR }], { x: textX, y: top + SPLAT_BASELINE + SPLAT_TEXT_OFFSET });
}
