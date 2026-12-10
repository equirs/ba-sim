import type { OpponentHitpointsStyle } from "../../render/view";
import type { CombatNpc } from "../../sim/penance/combat-npcs/combat-npc";
import type { Game } from "../../sim/game";
import type { Player } from "../../sim/player/player";
import type { Point } from "../../render/camera";
import type { GuiCanvas, Size } from "../gui-canvas";
import { BORDER, drawPanel, LINE_HEIGHT, MIN_WIDTH } from "./overlay-panel";

const HP_COLORS = { left: "rgba(0, 146, 54, 0.902)", lost: "rgba(102, 15, 16, 0.902)" };
const WHITE = "#ffffff";
// the plugin forgets the opponent this long after the player stops interacting
const FORGET_MS = 5000;
const TICK_MS = 600;
const NAMES = { fighter: "Penance Fighter", ranger: "Penance Ranger" } as const;

/**
 * Tracks the player's opponent as RuneLite's Opponent Information plugin does: the fighter or ranger they last
 * attacked, forgotten 5 seconds after they stop attacking. Time counts in game ticks, so seeking the timeline agrees.
 */
export class OpponentInfo {
  private game: Game | null = null;
  private opponent: CombatNpc | null = null;
  private stoppedOn: number | null = null;

  update(game: Game, player: Player): void {
    if (game !== this.game || (this.stoppedOn !== null && game.ticks < this.stoppedOn)) {
      this.game = game;
      this.opponent = null;
      this.stoppedOn = null;
    }
    const target = player.interaction;
    const attacked = target?.kind === "attack" ? game.combat[target.npc].list.find(({ id }) => id === target.id) : null;
    if (attacked !== null && attacked !== undefined) {
      this.opponent = attacked;
      this.stoppedOn = null;
    } else if (this.opponent !== null) {
      this.stoppedOn ??= game.ticks;
      if ((game.ticks - this.stoppedOn) * TICK_MS > FORGET_MS) {
        this.opponent = null;
      }
    }
  }

  /**
   * Draws the opponent's name and exact hitpoints from the point, once a hit has shown its health bar. Returns the
   * panel's size, or null when it isn't drawn.
   */
  draw({ ctx, assets }: GuiCanvas, at: Point, ticks: number, style: OpponentHitpointsStyle): Size | null {
    const npc = this.opponent;
    if (npc === null || !npc.hits.some((hit) => hit.tick <= ticks)) {
      return null;
    }
    const font = assets.fonts.plain12;
    const name = NAMES[npc.kind];
    const width = Math.max(MIN_WIDTH, font.width(name) + 2 * BORDER);
    const height = 2 * BORDER + 2 * LINE_HEIGHT;
    drawPanel(ctx, { ...at, width, height });
    const inner = { x: at.x + BORDER, width: width - 2 * BORDER };
    const title = { y: at.y + BORDER };
    font.draw(ctx, [{ text: name, color: WHITE }], {
      x: inner.x + Math.trunc((inner.width - font.width(name)) / 2),
      y: title.y + LINE_HEIGHT,
    });
    const bar = { ...inner, y: title.y + LINE_HEIGHT };
    const share = Math.max(npc.hitpoints, 0) / npc.maxHitpoints;
    const filled = Math.trunc(bar.width * Math.min(1, share));
    ctx.fillStyle = HP_COLORS.lost;
    ctx.fillRect(bar.x + filled, bar.y, bar.width - filled, LINE_HEIGHT);
    ctx.fillStyle = HP_COLORS.left;
    ctx.fillRect(bar.x, bar.y, filled, LINE_HEIGHT);
    const label = hitpointsLabel(Math.max(npc.hitpoints, 0), npc.maxHitpoints, style);
    font.draw(ctx, [{ text: label, color: WHITE }], {
      x: bar.x + Math.trunc((bar.width - font.width(label)) / 2),
      y: bar.y + LINE_HEIGHT,
    });
    return { width, height };
  }
}

/** Returns the bar's label in the style: "45/60", "75.0%" or "45/60 (75.0%)". */
export function hitpointsLabel(hitpoints: number, max: number, style: OpponentHitpointsStyle): string {
  const percent = `${((100 * hitpoints) / max).toFixed(1)}%`;
  const full = `${hitpoints}/${max}`;
  return style === "percentage" ? percent : style === "both" ? `${full} (${percent})` : full;
}
