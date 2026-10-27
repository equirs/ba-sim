import type { Game } from "../sim/game";
import type { Runner } from "../sim/runners/runner";
import type { Camera, Point } from "./camera";
import { positionAlong } from "./interpolate";
import { PALETTE } from "./palette";

// ticks a runner's overhead text stays up
const SPEECH_TICKS = 2;

/** Draws runners with their spawn number and overhead text, plus their cycle state when asked. */
export function paintRunners(
  ctx: CanvasRenderingContext2D,
  camera: Camera,
  game: Game,
  { progress, showState }: { progress: number; showState: boolean },
): void {
  for (const runner of game.runners.list) {
    const moved = runner.position !== runner.previousPosition;
    const at = positionAlong(runner.previousPosition, moved ? [runner.position] : [], progress);
    if (showState) {
      paintState(ctx, camera, runner, at);
    }
    paintBody(ctx, camera, runner, at);
    if (runner.speech !== null && game.ticks - runner.speech.tick < SPEECH_TICKS) {
      paintText(ctx, camera.toScreen({ x: at.x, y: at.y + 0.9 }), runner.speech.text, PALETTE.speech);
    }
  }
}

function paintBody(ctx: CanvasRenderingContext2D, camera: Camera, runner: Runner, at: Point): void {
  const center = camera.toScreen(at);
  ctx.fillStyle = runner.dying ? PALETTE.runnerDying : PALETTE.runner;
  ctx.beginPath();
  ctx.arc(center.x, center.y, camera.tileSize * 0.3, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = PALETTE.label;
  ctx.font = `bold ${Math.floor(camera.tileSize * 0.4)}px system-ui, sans-serif`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(String(runner.id), center.x, center.y + 1);
}

// the cycle tick, and lines to the destination (dashed) and the targeted food (solid)
function paintState(ctx: CanvasRenderingContext2D, camera: Camera, runner: Runner, at: Point): void {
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
  const label = `c${runner.cycleTick} m${runner.movementCount}`;
  paintText(ctx, camera.toScreen({ x: at.x, y: at.y - 0.75 }), label, PALETTE.runnerState);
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
