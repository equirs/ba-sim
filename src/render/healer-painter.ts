import type { Camera } from "./camera";
import type { Frame } from "./view";
import type { Healer } from "../sim/healers/healer";
import { npcMenuOrder } from "../sim/npc-stacks";
import { actorAlong } from "./interpolate";
import { PALETTE } from "./palette";

// ticks a healer's last hit stays up
const EFFECT_TICKS = 2;

interface HealerFrame extends Pick<Frame, "game" | "player" | "progress" | "clientOverheads"> {
  /** Whether healers show their spawn number and how much food they have eaten. */
  readonly showCounts: boolean;
}

/** Draws penance healers. Their hitpoints, last hit and food count show too, unless the client draws those. */
export function paintHealers(ctx: CanvasRenderingContext2D, camera: Camera, frame: HealerFrame): void {
  const { game, player, progress, showCounts } = frame;
  // the top of a stack's menu paints last, so it shows on top as in the client
  const menu = npcMenuOrder(game.npcOrder(player));
  const paintOrder = [...game.healers.list].sort((a, b) => menu.indexOf(b) - menu.indexOf(a));
  for (const healer of paintOrder) {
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
    if (showCounts) {
      ctx.fillStyle = PALETTE.label;
      ctx.font = `bold ${Math.floor(radius * 1.2)}px system-ui, sans-serif`;
      ctx.fillText(String(healer.id), center.x, center.y + 1);
    }
    paintHealerText(ctx, camera, frame, healer);
  }
}

function paintHealerText(
  ctx: CanvasRenderingContext2D,
  camera: Camera,
  { game, progress, clientOverheads, showCounts }: HealerFrame,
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
  if (showCounts && !clientOverheads && healer.foodsEaten > 0) {
    const count = camera.toScreen({ x: at.x, y: at.y + 1.1 });
    ctx.strokeText(String(healer.foodsEaten), count.x, count.y);
    ctx.fillStyle = PALETTE.goodFood;
    ctx.fillText(String(healer.foodsEaten), count.x, count.y);
  }
}
