import type { Game } from "../sim/game";
import type { Runner } from "../sim/runners/runner";
import { runnerPath } from "../sim/runners/runner-movement";
import type { Camera, Point } from "./camera";
import { PALETTE } from "./palette";
import { placeRunners } from "./runner-placement";
import { runnerStateRuns, type TextRun } from "./runner-state";
import type { StackSlot } from "./stack-layout";

// ticks a runner's overhead text stays up
const SPEECH_TICKS = 2;
// tiles between the overhead text lines of stacked runners
const LINE_SPACING = 0.5;

/**
 * Draws runners with their spawn number and overhead text, or their cycle state in place of the number when asked. Runners sharing a
 * tile are drawn side by side, with their text in separate lines, so a stack doesn't look like one runner.
 */
export function paintRunners(
  ctx: CanvasRenderingContext2D,
  camera: Camera,
  game: Game,
  { progress, showState }: { progress: number; showState: boolean },
): void {
  for (const { runner, center, at, slot } of placeRunners(game.runners.list, progress)) {
    if (showState) {
      paintState(ctx, camera, { game, runner, at, line: center.y - 0.75 - slot.index * LINE_SPACING });
    }
    paintBody(ctx, camera, runner, { at, slot, numbered: !showState });
    if (runner.speech !== null && game.ticks - runner.speech.tick < SPEECH_TICKS) {
      const line = { x: center.x, y: center.y + 0.9 + slot.index * LINE_SPACING };
      paintText(ctx, camera.toScreen(line), runner.speech.text, PALETTE.speech);
    }
  }
}

function paintBody(
  ctx: CanvasRenderingContext2D,
  camera: Camera,
  runner: Runner,
  { at, slot, numbered }: { at: Point; slot: StackSlot; numbered: boolean },
): void {
  const center = camera.toScreen(at);
  const radius = camera.tileSize * (slot.size === 1 ? 0.3 : 0.22);
  ctx.fillStyle = runner.dying ? PALETTE.runnerDying : PALETTE.runner;
  ctx.strokeStyle = PALETTE.label;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.arc(center.x, center.y, radius, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  if (!numbered) {
    return;
  }
  ctx.fillStyle = PALETTE.label;
  ctx.font = `bold ${Math.floor(radius * 1.3)}px system-ui, sans-serif`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(String(runner.id), center.x, center.y + 1);
}

// the cycle tick, and the path to the destination: dashed for a free movement, solid to targeted food
function paintState(
  ctx: CanvasRenderingContext2D,
  camera: Camera,
  { game, runner, at, line }: { game: Game; runner: Runner; at: Point; line: number },
): void {
  const from = camera.toScreen(at);
  ctx.strokeStyle = runner.target === null ? PALETTE.runnerPath : PALETTE.runnerTarget;
  ctx.lineWidth = 2;
  ctx.setLineDash(runner.target === null ? [4, 4] : []);
  ctx.beginPath();
  ctx.moveTo(from.x, from.y);
  for (const step of runnerPath(game, runner)) {
    const to = camera.toScreen({ x: step.x + 0.5, y: step.y + 0.5 });
    ctx.lineTo(to.x, to.y);
  }
  ctx.stroke();
  ctx.setLineDash([]);
  paintText(ctx, camera.toScreen({ x: at.x, y: line }), runnerStateRuns(game, runner));
}

// outlined text centered on the point, in one color or colored runs
function paintText(
  ctx: CanvasRenderingContext2D,
  at: Point,
  text: string | readonly TextRun[],
  color: string = PALETTE.runnerState,
): void {
  const runs = typeof text === "string" ? [{ text, color }] : text;
  ctx.font = "bold 12px system-ui, sans-serif";
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  ctx.lineWidth = 3;
  ctx.strokeStyle = PALETTE.label;
  let x = at.x - ctx.measureText(runs.map((run) => run.text).join("")).width / 2;
  const placed = runs.map((run) => {
    const left = x;
    x += ctx.measureText(run.text).width;
    return { ...run, left };
  });
  // every outline goes down first, so none covers the edge of a neighboring run
  placed.forEach((run) => ctx.strokeText(run.text, run.left, at.y));
  placed.forEach((run) => {
    ctx.fillStyle = run.color;
    ctx.fillText(run.text, run.left, at.y);
  });
}
