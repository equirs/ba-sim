import type { Game } from "../sim/game";
import type { Runner } from "../sim/runners/runner";
import type { Camera, Point } from "./camera";
import { positionAlong } from "./interpolate";
import { PALETTE } from "./palette";
import { stackOffset, stackSlots, type StackSlot } from "./stack-layout";

// ticks a runner's overhead text stays up
const SPEECH_TICKS = 2;
// tiles between the overhead text lines of stacked runners
const LINE_SPACING = 0.5;

/**
 * Draws runners with their spawn number and overhead text, plus their cycle state when asked. Runners sharing a
 * tile are drawn side by side, with their text in separate lines, so a stack doesn't look like one runner.
 */
export function paintRunners(
  ctx: CanvasRenderingContext2D,
  camera: Camera,
  game: Game,
  { progress, showState }: { progress: number; showState: boolean },
): void {
  const slots = stackSlots(game.runners.list, (runner) => runner.position);
  for (const runner of game.runners.list) {
    const slot = slots.get(runner) ?? { index: 0, size: 1 };
    const moved = runner.position !== runner.previousPosition;
    const center = positionAlong(runner.previousPosition, moved ? [runner.position] : [], progress);
    const at = { x: center.x + stackOffset(slot), y: center.y };
    if (showState) {
      paintState(ctx, camera, runner, { at, line: center.y - 0.75 - slot.index * LINE_SPACING });
    }
    paintBody(ctx, camera, runner, { at, slot });
    if (runner.speech !== null && game.ticks - runner.speech.tick < SPEECH_TICKS) {
      const line = { x: center.x, y: center.y + 0.9 + slot.index * LINE_SPACING };
      paintText(ctx, camera.toScreen(line), runner.speech.text, PALETTE.speech);
    }
  }
}

function paintBody(ctx: CanvasRenderingContext2D, camera: Camera, runner: Runner, { at, slot }: { at: Point; slot: StackSlot }): void {
  const center = camera.toScreen(at);
  const radius = camera.tileSize * (slot.size === 1 ? 0.3 : 0.22);
  ctx.fillStyle = runner.dying ? PALETTE.runnerDying : PALETTE.runner;
  ctx.strokeStyle = PALETTE.label;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.arc(center.x, center.y, radius, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = PALETTE.label;
  ctx.font = `bold ${Math.floor(radius * 1.3)}px system-ui, sans-serif`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(String(runner.id), center.x, center.y + 1);
}

// the cycle tick, and lines to the destination (dashed) and the targeted food (solid)
function paintState(ctx: CanvasRenderingContext2D, camera: Camera, runner: Runner, { at, line }: { at: Point; line: number }): void {
  const from = camera.toScreen(at);
  const to = camera.toScreen({ x: runner.destination.x + 0.5, y: runner.destination.y + 0.5 });
  ctx.strokeStyle = runner.target === null ? PALETTE.runnerPath : PALETTE.runnerTarget;
  ctx.lineWidth = 2;
  ctx.setLineDash(runner.target === null ? [4, 4] : []);
  ctx.beginPath();
  ctx.moveTo(from.x, from.y);
  ctx.lineTo(to.x, to.y);
  ctx.stroke();
  ctx.setLineDash([]);
  const label = `#${runner.id} c${runner.cycleTick} m${runner.movementCount}`;
  paintText(ctx, camera.toScreen({ x: at.x, y: line }), label, PALETTE.runnerState);
}

function paintText(ctx: CanvasRenderingContext2D, at: Point, text: string, color: string): void {
  ctx.font = "bold 12px system-ui, sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.lineWidth = 3;
  ctx.strokeStyle = PALETTE.label;
  ctx.strokeText(text, at.x, at.y);
  ctx.fillStyle = color;
  ctx.fillText(text, at.x, at.y);
}
