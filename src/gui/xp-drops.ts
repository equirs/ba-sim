import type { ClientLayout } from "../render/view";
import { xpOf, type CombatSkill } from "../sim/combat/xp";
import type { Game } from "../sim/game";
import type { Player } from "../sim/player";
import type { GuiCanvas, Size } from "./gui-canvas";
import { SKILL_SPRITES } from "./sprites";

const CYCLES_PER_TICK = 30;
// interface 122 mounts in a viewport container the canvas less these sizes (161.7 classic, 164.7 modern)
const CONTAINER_MARGIN: Readonly<Record<ClientLayout, Size>> = {
  classic: { width: 250, height: 165 },
  modern: { width: 215, height: 165 },
};
// the drop area (122.17): 4 in from each side, below the counter and its progress bar (script 999), and 6531/16384 of
// the container's height
const AREA = { inset: 4, top: 38, heightShare: 6531 / 16384 };
// the user's settings: smallest size (font 494, 16 pixel icons) and default speed (enum 1171's default, script 1004)
const ICON = 16;
const DURATION_CYCLES = 100;
const TEXT_GAP = 3;
const WHITE = "#ffffff";

/** A drop on its way up: when it starts, in client cycles, its icon and its text. */
interface Drop {
  readonly start: number;
  /** The skill whose icon the drop shows, or null for a damage drop, which has none. */
  readonly skill: CombatSkill | null;
  readonly text: string;
}

/** What the drops show: the experience per skill, or with our own setting, each tick's damage once without an icon. */
export interface XpDropOptions {
  readonly layout: ClientLayout;
  readonly showDamage: boolean;
}

/**
 * Draws the viewer's XP drops as the client lays them out with the user's settings (position right, group off):
 * scripts 1004, 1005 and 996. A drop starts at the bottom of its area and moves to the top in 100 client cycles. Drops
 * queued together start 12 cycles apart, so they stack.
 */
export function drawXpDrops(
  { ctx, assets, view }: GuiCanvas,
  { game, player, time }: { readonly game: Game; readonly player: Player; readonly time: number },
  options: XpDropOptions,
): void {
  const margin = CONTAINER_MARGIN[options.layout];
  const area = {
    x: AREA.inset,
    y: AREA.top,
    width: view.width - margin.width - 2 * AREA.inset,
    height: Math.trunc((view.height - margin.height) * AREA.heightShare),
  };
  const now = Math.floor(time * CYCLES_PER_TICK);
  const shown = xpDropsOf(game, player, options.showDamage, area.height).filter(
    ({ start }) => now >= start && now - start < DURATION_CYCLES,
  );
  if (shown.length === 0) {
    return;
  }
  const font = assets.fonts.plain11;
  ctx.save();
  ctx.beginPath();
  ctx.rect(area.x, area.y, area.width, area.height);
  ctx.clip();
  for (const drop of shown) {
    const textWidth = font.width(drop.text);
    // the client's width with the icons it has: 15 each, then the gap and the text (script 996)
    const width = (drop.skill === null ? 0 : ICON - 1) + TEXT_GAP + textWidth;
    const left = area.x + area.width - width;
    // y mode 5: up from the bottom by a share of the area, in 16384ths
    const share = Math.trunc(((now - drop.start) * 16384) / DURATION_CYCLES);
    const y = area.y + area.height - ICON - ((share * area.height) >> 14);
    // the client scales the 25 pixel sprite down to the icon's 16 pixel widget
    if (drop.skill !== null) {
      ctx.drawImage(assets.sprites.get(SKILL_SPRITES[drop.skill])!, left, y, ICON, ICON);
    }
    font.draw(ctx, [{ text: drop.text, color: WHITE }], {
      x: left + width - textWidth,
      y: font.middleBaseline(y, ICON),
    });
  }
  ctx.restore();
}

/** Returns every drop since the wave started, each starting no sooner than its tick or a gap after the one before. */
export function xpDropsOf(game: Game, player: Player, showDamage: boolean, areaHeight: number): Drop[] {
  const gap = 1 + Math.trunc((ICON * DURATION_CYCLES) / Math.max(areaHeight, 100));
  // each skill's experience in thirds, which keeps hitpoints' 4/3 per damage whole
  const totals = new Map<CombatSkill, number>();
  const drops: Drop[] = [];
  let last = -Infinity;
  for (const gain of game.xpGains) {
    if (gain.player !== player) {
      continue;
    }
    const lines = showDamage
      ? [{ skill: null, amount: gain.damage }]
      : gain.skills.map((skill) => {
          const before = totals.get(skill) ?? 0;
          const after = before + Math.round(3 * xpOf(gain, skill));
          totals.set(skill, after);
          return { skill, amount: Math.floor(after / 3) - Math.floor(before / 3) };
        });
    for (const { skill, amount } of lines.filter((line) => line.amount > 0)) {
      last = Math.max(gain.tick * CYCLES_PER_TICK, last + gap);
      drops.push({ start: last, skill, text: amount.toLocaleString("en-US") });
    }
  }
  return drops;
}
