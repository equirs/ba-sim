import type { Game } from "../../sim/game";
import type { Runner } from "../../sim/penance/runners/runner";
import type { Camera, Point } from "../camera";
import { PALETTE } from "../palette";
import type { ActorOpacity } from "./render-fade";
import type { StackedActor } from "../actor-stacks";
import { placeRunners, runnerPathLine } from "../motion/runner-placement";
import { runnerInfoRuns, type RunnerInfoOptions } from "../motion/runner-state";
import type { StackSlot } from "./stack-layout";
import type { TextRun } from "../text-run";
import type { DisplayOptions } from "../view";

// ticks a runner's overhead text stays up
const SPEECH_TICKS = 2;
// tiles between the overhead text lines of stacked runners
const LINE_SPACING = 0.5;

/**
 * Draws the runners the viewer's client draws, with their overhead text, and their timers, eat times and paths when
 * asked. Of a still stack only the top draws, and moving runners sharing a tile draw side by side with their text in
 * separate lines.
 */
export function paintRunners(
  ctx: CanvasRenderingContext2D,
  camera: Camera,
  game: Game,
  {
    progress,
    options,
    opacity,
    drawn,
  }: {
    progress: number;
    options: RunnerInfoOptions & Pick<DisplayOptions, "showRunnerTargetLines">;
    opacity: ActorOpacity;
    drawn: ReadonlySet<StackedActor>;
  },
): void {
  const shown = game.runners.list.filter((runner) => drawn.has(runner));
  for (const { runner, center, at, slot } of placeRunners(shown, progress)) {
    ctx.globalAlpha = opacity(runner.position);
    if (options.showRunnerTargetLines) {
      paintPath(ctx, camera, { game, runner, center });
    }
    const info = runnerInfoRuns(game, runner, options);
    if (info.length > 0) {
      const line = { x: at.x, y: center.y - 0.75 - slot.index * LINE_SPACING };
      paintText(ctx, camera.toScreen(line), info);
    }
    paintBody(ctx, camera, runner, { at, slot });
    if (runner.speech !== null && game.ticks - runner.speech.tick < SPEECH_TICKS) {
      const line = { x: center.x, y: center.y + 0.9 + slot.index * LINE_SPACING };
      paintText(ctx, camera.toScreen(line), runner.speech.text, PALETTE.speech);
    }
  }
  ctx.globalAlpha = 1;
}

function paintBody(
  ctx: CanvasRenderingContext2D,
  camera: Camera,
  runner: Runner,
  { at, slot }: { at: Point; slot: StackSlot },
): void {
  const center = camera.toScreen(at);
  const half = camera.tileSize * (slot.size === 1 ? 0.3 : 0.22);
  ctx.fillStyle = runner.dying ? PALETTE.runnerDying : PALETTE.runner;
  ctx.strokeStyle = PALETTE.label;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.rect(center.x - half, center.y - half, half * 2, half * 2);
  ctx.fill();
  ctx.stroke();
}

// the path to the destination: dashed for a free movement, solid to targeted food
function paintPath(
  ctx: CanvasRenderingContext2D,
  camera: Camera,
  { game, runner, center }: { game: Game; runner: Runner; center: Point },
): void {
  ctx.strokeStyle = runner.target === null ? PALETTE.runnerPath : PALETTE.runnerTarget;
  ctx.lineWidth = 2;
  ctx.setLineDash(runner.target === null ? [4, 4] : []);
  ctx.beginPath();
  for (const point of runnerPathLine(game, runner, center)) {
    const to = camera.toScreen(point);
    ctx.lineTo(to.x, to.y);
  }
  ctx.stroke();
  ctx.setLineDash([]);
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
