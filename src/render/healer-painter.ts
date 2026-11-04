import type { Game } from "../sim/game";
import type { Camera } from "./camera";
import { positionAlong } from "./interpolate";
import { PALETTE } from "./palette";

// ticks a healer's spray and last hit stay up
const EFFECT_TICKS = 2;

/** Draws penance healers with their spawn number, hitpoints, spray and last hit. */
export function paintHealers(ctx: CanvasRenderingContext2D, camera: Camera, game: Game, progress: number): void {
  for (const healer of game.healers.list) {
    const moved = healer.position !== healer.previousPosition;
    const at = positionAlong(healer.previousPosition, moved ? [healer.position] : [], progress);
    const center = camera.toScreen(at);
    const radius = camera.tileSize * 0.34;
    ctx.fillStyle = healer.dying ? PALETTE.healerDying : PALETTE.healer;
    ctx.strokeStyle = healer.poisoned ? PALETTE.goodFood : PALETTE.label;
    ctx.lineWidth = healer.poisoned ? 2 : 1;
    ctx.beginPath();
    ctx.rect(center.x - radius, center.y - radius, radius * 2, radius * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = PALETTE.label;
    ctx.font = `bold ${Math.floor(radius * 1.2)}px system-ui, sans-serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(String(healer.id), center.x, center.y + 1);
    const text = [`${healer.hitpoints}/${healer.maxHitpoints}`];
    if (healer.lastHit !== null && game.ticks - healer.lastHit.tick < EFFECT_TICKS) {
      text.push(`-${healer.lastHit.amount}`);
    }
    if (healer.sprayedOn !== null && game.ticks - healer.sprayedOn < EFFECT_TICKS) {
      text.push("spray");
    }
    ctx.font = "bold 11px system-ui, sans-serif";
    ctx.lineWidth = 3;
    ctx.strokeStyle = PALETTE.label;
    const label = camera.toScreen({ x: at.x, y: at.y + 0.7 });
    ctx.strokeText(text.join(" "), label.x, label.y);
    ctx.fillStyle = PALETTE.runnerState;
    ctx.fillText(text.join(" "), label.x, label.y);
  }
}
