import { DEFENDER_DISPENSER_OBJECT } from "../sim/arena-layout";
import type { Game } from "../sim/game";
import type { Tile } from "../sim/tile";
import type { Camera } from "./camera";
import { PALETTE } from "./palette";

/** Draws the defender dispenser and each trap with its charges. */
export function paintObjects(ctx: CanvasRenderingContext2D, camera: Camera, game: Game): void {
  labelTile(ctx, camera, DEFENDER_DISPENSER_OBJECT, { color: PALETTE.dispenser, label: "D" });
  for (const trap of Object.values(game.traps)) {
    const color = trap.charges === 0 ? PALETTE.trapBroken : PALETTE.trap;
    labelTile(ctx, camera, trap.tile, { color, label: String(trap.charges) });
  }
}

interface Marker {
  readonly color: string;
  readonly label: string;
}

function labelTile(ctx: CanvasRenderingContext2D, camera: Camera, t: Tile, { color, label }: Marker): void {
  const corner = camera.tileCorner(t);
  const size = camera.tileSize;
  const inset = size * 0.15;
  ctx.strokeStyle = color;
  ctx.lineWidth = 2;
  ctx.strokeRect(corner.x + inset, corner.y + inset, size - 2 * inset, size - 2 * inset);
  ctx.fillStyle = color;
  ctx.font = `bold ${Math.floor(size * 0.45)}px system-ui, sans-serif`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(label, corner.x + size / 2, corner.y + size / 2 + 1);
}
