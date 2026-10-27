import type { Game } from "../sim/game";
import type { Tile } from "../sim/tile";
import { Camera, type Point } from "./camera";
import { paintGroundItems } from "./ground-painter";
import { positionAlong } from "./interpolate";
import { paintMap } from "./map-painter";
import { paintObjects } from "./object-painter";
import { PALETTE } from "./palette";

/** Draws the game top-down onto a 2D canvas, following the defender. */
export class CanvasRenderer {
  readonly camera = new Camera();
  hoveredTile: Tile | null = null;
  /** Whether food is outlined by whether it matched the call, which the game itself never shows. */
  showFoodQuality = true;
  private readonly ctx: CanvasRenderingContext2D;

  constructor(private readonly canvas: HTMLCanvasElement) {
    const ctx = canvas.getContext("2d");
    if (ctx === null) {
      throw new Error("2D canvas is not supported");
    }
    this.ctx = ctx;
  }

  /** Draws a frame, where progress is how far the current tick has advanced (0 to 1). */
  render(game: Game, progress: number): void {
    this.resize();
    const { ctx, camera } = this;
    const player = game.defender;
    const playerAt = positionAlong(player.previousPosition, player.stepsThisTick, progress);
    camera.center = playerAt;

    ctx.fillStyle = PALETTE.void;
    ctx.fillRect(0, 0, camera.width, camera.height);
    paintMap(ctx, camera, game.map);
    paintObjects(ctx, camera, game);
    paintGroundItems(ctx, camera, game.ground.all(), this.showFoodQuality);
    if (this.hoveredTile !== null) {
      this.outlineTile(this.hoveredTile, PALETTE.hover);
    }
    if (player.destination !== null) {
      this.markDestination(player.destination);
    }
    this.outlineTile(player.position, PALETTE.trueTile);
    this.drawPlayer(playerAt);
  }

  private resize(): void {
    const ratio = window.devicePixelRatio || 1;
    const width = this.canvas.clientWidth;
    const height = this.canvas.clientHeight;
    if (this.canvas.width !== Math.round(width * ratio) || this.canvas.height !== Math.round(height * ratio)) {
      this.canvas.width = Math.round(width * ratio);
      this.canvas.height = Math.round(height * ratio);
    }
    this.ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    this.camera.width = width;
    this.camera.height = height;
  }

  private outlineTile(t: Tile, color: string): void {
    const corner = this.camera.tileCorner(t);
    const size = this.camera.tileSize;
    this.ctx.strokeStyle = color;
    this.ctx.lineWidth = 2;
    this.ctx.strokeRect(corner.x + 1, corner.y + 1, size - 2, size - 2);
  }

  private markDestination(t: Tile): void {
    const corner = this.camera.tileCorner(t);
    const size = this.camera.tileSize;
    this.ctx.fillStyle = PALETTE.destination;
    this.ctx.globalAlpha = 0.35;
    this.ctx.fillRect(corner.x, corner.y, size, size);
    this.ctx.globalAlpha = 1;
  }

  private drawPlayer(at: Point): void {
    const center = this.camera.toScreen(at);
    this.ctx.fillStyle = PALETTE.player;
    this.ctx.beginPath();
    this.ctx.arc(center.x, center.y, this.camera.tileSize * 0.3, 0, Math.PI * 2);
    this.ctx.fill();
  }
}
