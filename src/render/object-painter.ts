import { DEFENDER_DISPENSER_OBJECT } from "../sim/arena-layout";
import type { Game } from "../sim/game";
import type { Tile } from "../sim/tile";
import type { Camera } from "./camera";
import { PALETTE } from "./palette";

/** Draws the defender dispenser and each trap. */
export function paintObjects(ctx: CanvasRenderingContext2D, camera: Camera, game: Game): void {
  paintObject(ctx, camera, DEFENDER_DISPENSER_OBJECT, PALETTE.dispenser);
  const corner = camera.tileCorner(DEFENDER_DISPENSER_OBJECT);
  const size = camera.tileSize;
  ctx.fillStyle = PALETTE.dispenser;
  ctx.font = `bold ${Math.floor(size * 0.45)}px system-ui, sans-serif`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText("D", corner.x + size / 2, corner.y + size / 2 + 1);
  for (const trap of Object.values(game.traps)) {
    paintObject(ctx, camera, trap.tile, trap.charges === 0 ? PALETTE.trapBroken : PALETTE.trap);
  }
}

function paintObject(ctx: CanvasRenderingContext2D, camera: Camera, t: Tile, color: string): void {
  const corner = camera.tileCorner(t);
  const size = camera.tileSize;
  const inset = size * 0.15;
  ctx.strokeStyle = color;
  ctx.lineWidth = 2;
  ctx.strokeRect(corner.x + inset, corner.y + inset, size - 2 * inset, size - 2 * inset);
}
