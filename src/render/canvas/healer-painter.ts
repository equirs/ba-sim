import type { Camera, Point } from "../camera";
import { healerLabel, poisonRuns, spaced, type HealerInfoOptions } from "../healer-info";
import type { Frame } from "../view";
import type { Healer } from "../../sim/penance/healers/healer";
import { npcMenuOrder } from "../npc-stacks";
import { actorAlong } from "../motion/interpolate";
import { PALETTE } from "../palette";
import type { ActorOpacity } from "./render-fade";
import type { TextRun } from "../text-run";

// ticks a healer's last hit stays up
const EFFECT_TICKS = 2;

interface HealerFrame extends Pick<Frame, "game" | "player" | "progress" | "clientOverheads"> {
  readonly healerInfo: HealerInfoOptions;
  readonly opacity: ActorOpacity;
}

/** Draws penance healers. Their hitpoints, last hit and poison info show too, unless the client draws those. */
export function paintHealers(ctx: CanvasRenderingContext2D, camera: Camera, frame: HealerFrame): void {
  const { game, player, progress, healerInfo, opacity } = frame;
  // the top of a stack's menu paints last, so it shows on top as in the client
  const menu = npcMenuOrder(game.npcOrder(player));
  const paintOrder = [...game.healers.list].sort((a, b) => menu.indexOf(b) - menu.indexOf(a));
  for (const healer of paintOrder) {
    ctx.globalAlpha = opacity(healer.position);
    const at = actorAlong(healer, progress);
    const center = camera.toScreen(at);
    const radius = camera.tileSize * 0.34;
    ctx.fillStyle = healer.dying ? PALETTE.healerDying : PALETTE.healer;
    ctx.strokeStyle = healer.poisoned ? PALETTE.goodFood : PALETTE.label;
    ctx.lineWidth = healer.poisoned ? 2 : 1;
    ctx.beginPath();
    ctx.rect(center.x - radius, center.y - radius, radius * 2, radius * 2);
    ctx.fill();
    ctx.stroke();
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    const label = healerLabel(healer, healerInfo.healerLabel);
    if (label !== null) {
      ctx.fillStyle = PALETTE.label;
      // smaller for spawn times, so they fit in the square
      ctx.font = `bold ${Math.floor(radius * (label.length > 2 ? 0.8 : 1.2))}px system-ui, sans-serif`;
      ctx.fillText(label, center.x, center.y + 1);
    }
    paintHealerText(ctx, camera, frame, healer);
  }
  ctx.globalAlpha = 1;
}

function paintHealerText(
  ctx: CanvasRenderingContext2D,
  camera: Camera,
  { game, progress, clientOverheads, healerInfo }: HealerFrame,
  healer: Healer,
): void {
  const at = actorAlong(healer, progress);
  const text = clientOverheads ? [] : [`${healer.hitpoints}/${healer.maxHitpoints}`];
  if (!clientOverheads && healer.lastHit !== null && game.ticks - healer.lastHit.tick < EFFECT_TICKS) {
    text.push(`-${healer.lastHit.amount}`);
  }
  ctx.font = "bold 11px system-ui, sans-serif";
  ctx.lineWidth = 3;
  ctx.strokeStyle = PALETTE.label;
  // under the square when the client's health bar sits above it
  const label = camera.toScreen({ x: at.x, y: at.y + (clientOverheads ? -0.7 : 0.7) });
  ctx.strokeText(text.join(" "), label.x, label.y);
  ctx.fillStyle = PALETTE.runnerState;
  ctx.fillText(text.join(" "), label.x, label.y);
  if (!clientOverheads) {
    paintRuns(ctx, spaced(poisonRuns(healer, game.ticks, healerInfo)), camera.toScreen({ x: at.x, y: at.y + 1.1 }));
  }
}

// centered on the point, with the outline the label style set
function paintRuns(ctx: CanvasRenderingContext2D, runs: readonly TextRun[], center: Point): void {
  const width = runs.reduce((sum, { text }) => sum + ctx.measureText(text).width, 0);
  let x = center.x - width / 2;
  ctx.textAlign = "left";
  for (const { text, color } of runs) {
    ctx.strokeText(text, x, center.y);
    ctx.fillStyle = color;
    ctx.fillText(text, x, center.y);
    x += ctx.measureText(text).width;
  }
  ctx.textAlign = "center";
}
