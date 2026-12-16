import type { Camera } from "../camera";
import { healerLabel, type HealerInfoOptions } from "../healer-info";
import type { Frame } from "../view";
import { actorAlong } from "../motion/interpolate";
import { PALETTE } from "../palette";
import type { ActorOpacity } from "./render-fade";
import type { StackedActor } from "../actor-stacks";

interface HealerFrame extends Pick<Frame, "game" | "progress"> {
  readonly healerInfo: HealerInfoOptions;
  readonly opacity: ActorOpacity;
  readonly drawn: ReadonlySet<StackedActor>;
}

/** Draws the healers the viewer's client draws, with their labels. The client's interface draws their hitpoints, hits and poison. */
export function paintHealers(ctx: CanvasRenderingContext2D, camera: Camera, frame: HealerFrame): void {
  const { game, progress, healerInfo, opacity, drawn } = frame;
  for (const healer of game.healers.list.filter((each) => drawn.has(each))) {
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
  }
  ctx.globalAlpha = 1;
}
