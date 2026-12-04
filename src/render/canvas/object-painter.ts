import { DEFENDER_DISPENSER_OBJECT, HEALER_DISPENSER_OBJECT } from "../../sim/arena-layout";
import type { Game } from "../../sim/game";
import type { Tile } from "../../sim/tile";
import type { Camera } from "../camera";
import { PALETTE } from "../palette";

/** Draws the defender and healer dispensers and each trap. */
export function paintObjects(ctx: CanvasRenderingContext2D, camera: Camera, game: Game): void {
  paintObject(ctx, camera, DEFENDER_DISPENSER_OBJECT, PALETTE.dispenser);
  paintObject(ctx, camera, HEALER_DISPENSER_OBJECT, PALETTE.healerDispenser);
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

/** Returns the square an object draws in on its tile. */
export function objectBox(camera: Camera, t: Tile): { x: number; y: number; size: number } {
  const corner = camera.tileCorner(t);
  const inset = camera.tileSize * 0.15;
  return { x: corner.x + inset, y: corner.y + inset, size: camera.tileSize - 2 * inset };
}

function paintObject(ctx: CanvasRenderingContext2D, camera: Camera, t: Tile, color: string): void {
  const { x, y, size } = objectBox(camera, t);
  ctx.strokeStyle = color;
  ctx.lineWidth = 2;
  ctx.strokeRect(x, y, size, size);
}
