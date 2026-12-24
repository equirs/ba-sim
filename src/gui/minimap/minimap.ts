import type { Point } from "../../render/camera";
import { positionAlong } from "../../render/motion/interpolate";
import { placeRunners } from "../../render/motion/runner-placement";
import type { Game } from "../../sim/game";
import type { Player } from "../../sim/player/player";
import { tile, type Tile } from "../../sim/tile";
import type { GuiCanvas, Size } from "../gui-canvas";
import { SPRITES } from "../sprites";
import { actorOpacity, type RenderRangeOptions } from "../../render/canvas/render-fade";

// the minimap of the resizable classic layout (interface 161): a container against the top-right corner holding the
// compass (161.29), the map (161.30) and the frame (161.32), each drawn through its sprite as a mask
const CONTAINER_WIDTH = 211;
const MAP = { right: 6, y: 8, size: 152 };
const COMPASS = { x: 34, y: 5, size: 35 };
// the layer over the compass that takes its clicks (161.31)
const COMPASS_CLICKS = { x: 32, y: 3, size: 36 };
const FRAME_WIDTH = 182;
// rows of the frame from the view's right edge (161.23 to 161.28), which keep clicks from reaching the game view
const SOLID_ROWS = [
  { y: 4, height: 40, width: 178 },
  { y: 44, height: 56, width: 166 },
  { y: 100, height: 25, width: 161 },
  { y: 125, height: 15, width: 151 },
  { y: 140, height: 15, width: 141 },
  { y: 155, height: 11, width: 121 },
] as const;
// the minimap image's pixels per tile
const PIXELS_PER_TILE = 4;
const REGION_PIXELS = 64 * PIXELS_PER_TILE;
// RuneLite's minimap zoom in drawn pixels per tile, which each wheel notch changes by a step
const ZOOM = { initial: PIXELS_PER_TILE, min: 2, max: 8, step: 0.25 };
// the client draws dots and the flag no farther than this from the map's center, in pixels
const DOT_RANGE = 80;
// the compass sprite's center, which the client turns it about
const COMPASS_CENTER = 25;
const DOTS = { item: 0, npc: 1, player: 2 } as const;
const LOCAL_PLAYER = "#ffffff";

// how far from the map's center a place beyond its edge is marked, in pixels
const EDGE_RANGE = 66;

/** Where a world point shows on the minimap, in view pixels. */
export interface MinimapPlace {
  readonly at: Point;
  /** The way to a point beyond the map, clockwise in degrees from right, whose place is then on the map's edge. */
  readonly beyond: number | null;
}

/** The game as the minimap shows it this frame. */
export interface MinimapFrame {
  readonly game: Game;
  readonly player: Player;
  readonly progress: number;
  /** The camera's turn in radians, clockwise from north looking down. */
  readonly yaw: number;
  /** Where the player is walking to, which the minimap flags. */
  readonly destination: Tile | null;
  /** How the dots of actors beyond the render distance show, as the view draws those actors. */
  readonly range: RenderRangeOptions;
}

/**
 * Draws the minimap and compass, turned with the camera, and turns clicks on the map into tiles. The wheel zooms the map
 * and a right click resets it, as RuneLite's minimap zoom does.
 */
export class Minimap {
  private readonly map = scratch(MAP.size);
  private readonly compass = scratch(COMPASS.size);
  private mask: ImageData | null = null;
  private zoom = ZOOM.initial;
  // the player's drawn tile position and the camera's turn in the last frame drawn, for mapping clicks
  private shown: { readonly center: Point; readonly yaw: number } | null = null;

  /** `drawn` tells whether the art has a minimap, which takes no clicks without one. */
  constructor(readonly drawn: () => boolean) {}

  /** Returns whether the minimap's frame covers the point, so clicks there don't reach the game view. */
  covers(view: Size, point: Point): boolean {
    return (
      this.drawn() &&
      SOLID_ROWS.some((row) => point.y >= row.y && point.y < row.y + row.height && point.x >= view.width - row.width)
    );
  }

  /** Returns whether the point is on the compass, whose options turn the camera. */
  onCompass(view: Size, point: Point): boolean {
    const [x, y] = [point.x - (view.width - CONTAINER_WIDTH + COMPASS_CLICKS.x), point.y - COMPASS_CLICKS.y];
    return this.drawn() && x >= 0 && y >= 0 && x < COMPASS_CLICKS.size && y < COMPASS_CLICKS.size;
  }

  /** Zooms the map by wheel notches over its box, down to zoom out, and returns whether the point was there. */
  scroll(view: Size, point: Point, notches: number): boolean {
    const [x, y] = [point.x - mapLeft(view), point.y - MAP.y];
    if (!this.drawn() || x < 0 || y < 0 || x >= MAP.size || y >= MAP.size) {
      return false;
    }
    this.zoom = zoomedBy(this.zoom, notches);
    return true;
  }

  /** Resets the zoom if the point is on the map, as a right click there does, and returns whether it was. */
  resetZoom(view: Size, point: Point): boolean {
    const onMap = this.mapPoint(view, point) !== null;
    if (onMap) {
      this.zoom = ZOOM.initial;
    }
    return onMap;
  }

  /** Returns the tile under a point on the map as last drawn, or null when the point is off the map. */
  tileAt(view: Size, point: Point): Tile | null {
    const at = this.mapPoint(view, point);
    if (at === null || this.shown === null) {
      return null;
    }
    const { center, yaw } = this.shown;
    const { east, north } = fromMinimap({ right: at.x - MAP.size / 2, up: MAP.size / 2 - at.y }, yaw);
    return tile(Math.floor(center.x + east / this.zoom), Math.floor(center.y + north / this.zoom));
  }

  /** Returns where the world point shows on the map as last drawn, or null while there is no map. */
  placeOf(view: Size, world: Point): MinimapPlace | null {
    if (!this.drawn() || this.shown === null) {
      return null;
    }
    const { center, yaw } = this.shown;
    const offset = { east: (world.x - center.x) * this.zoom, north: (world.y - center.y) * this.zoom };
    const { right, down, beyond } = withinEdge(toMinimap(offset, yaw));
    return { at: { x: mapLeft(view) + MAP.size / 2 + right, y: MAP.y + MAP.size / 2 + down }, beyond };
  }

  // the point's pixel in the map, or null when the map's mask leaves it out
  private mapPoint(view: Size, point: Point): Point | null {
    const x = Math.floor(point.x - mapLeft(view));
    const y = Math.floor(point.y - MAP.y);
    const inside =
      this.drawn() &&
      x >= 0 &&
      y >= 0 &&
      x < MAP.size &&
      y < MAP.size &&
      this.mask?.data[(y * MAP.size + x) * 4 + 3] === 0;
    return inside ? { x, y } : null;
  }

  draw(canvas: GuiCanvas, frame: MinimapFrame): void {
    if (!this.drawn()) {
      return;
    }
    const { ctx, assets, view } = canvas;
    const { player } = frame;
    // drawn positions are at tile centers
    const center = positionAlong(player.previousPosition, player.stepsThisTick, frame.progress);
    this.shown = { center, yaw: frame.yaw };
    const maskSprite = assets.sprites.get(SPRITES.minimapMask)!;
    this.mask ??= pixels(maskSprite);
    this.drawMap(canvas, frame, center);
    masked(this.map, maskSprite);
    ctx.drawImage(this.map.canvas, mapLeft(view), MAP.y);
    this.drawCompass(canvas, frame.yaw);
    ctx.drawImage(assets.sprites.get(SPRITES.minimapFrame)!, view.width - FRAME_WIDTH, 0);
  }

  private drawMap(
    { assets }: GuiCanvas,
    { game, player: you, progress, yaw, destination, range }: MinimapFrame,
    center: Point,
  ): void {
    const ctx = this.map;
    ctx.fillStyle = "#000000";
    ctx.fillRect(0, 0, MAP.size, MAP.size);
    const ground = assets.minimaps.get(game.region);
    if (ground !== undefined) {
      ctx.save();
      ctx.translate(MAP.size / 2, MAP.size / 2);
      ctx.rotate(-yaw);
      ctx.scale(this.zoom / PIXELS_PER_TILE, this.zoom / PIXELS_PER_TILE);
      ctx.drawImage(
        ground,
        -Math.floor(center.x * PIXELS_PER_TILE),
        -(REGION_PIXELS - Math.floor(center.y * PIXELS_PER_TILE)),
      );
      ctx.restore();
    }
    const dots = assets.frames.mapDots;
    const onMap = (at: Point, sprite: ImageBitmap) => drawOnMap(ctx, sprite, at, { center, yaw, zoom: this.zoom });
    const opacity = actorOpacity(you, range);
    game.ground
      .seenBy(you, game.ticks)
      .forEach((item) => onMap({ x: item.tile.x + 0.5, y: item.tile.y + 0.5 }, dots[DOTS.item]!));
    placeRunners(game.runners.list, progress).forEach(({ runner, center: at }) => {
      ctx.globalAlpha = opacity(runner.position);
      onMap(at, dots[DOTS.npc]!);
    });
    game.participants
      .filter(({ player }) => player !== you)
      .forEach(({ player }) => {
        ctx.globalAlpha = opacity(player.position);
        onMap(positionAlong(player.previousPosition, player.stepsThisTick, progress), dots[DOTS.player]!);
      });
    ctx.globalAlpha = 1;
    if (destination !== null) {
      onMap({ x: destination.x + 0.5, y: destination.y + 0.5 }, assets.frames.mapMarker[0]!);
    }
    ctx.fillStyle = LOCAL_PLAYER;
    ctx.fillRect(MAP.size / 2 - 1, MAP.size / 2 - 1, 3, 3);
  }

  private drawCompass({ ctx, assets, view }: GuiCanvas, yaw: number): void {
    const compass = this.compass;
    compass.clearRect(0, 0, COMPASS.size, COMPASS.size);
    compass.save();
    compass.translate(COMPASS.size / 2, COMPASS.size / 2);
    compass.rotate(-yaw);
    compass.drawImage(assets.sprites.get(SPRITES.compass)!, -COMPASS_CENTER, -COMPASS_CENTER);
    compass.restore();
    masked(compass, assets.sprites.get(SPRITES.compassMask)!);
    ctx.drawImage(compass.canvas, view.width - CONTAINER_WIDTH + COMPASS.x, COMPASS.y);
  }
}

/** Returns the minimap zoom after wheel notches, down to zoom out, within RuneLite's limits. */
export function zoomedBy(zoom: number, notches: number): number {
  return Math.min(Math.max(zoom - notches * ZOOM.step, ZOOM.min), ZOOM.max);
}

function mapLeft(view: Size): number {
  return view.width - MAP.right - MAP.size;
}

// draws a dot or flag centered on a tile position, as the client places them, if it is close enough to the player
function drawOnMap(
  ctx: CanvasRenderingContext2D,
  sprite: ImageBitmap,
  at: Point,
  { center, yaw, zoom }: { center: Point; yaw: number; zoom: number },
): void {
  const east = Math.floor(at.x * zoom) - Math.floor(center.x * zoom);
  const north = Math.floor(at.y * zoom) - Math.floor(center.y * zoom);
  if (east * east + north * north > DOT_RANGE * DOT_RANGE) {
    return;
  }
  const turned = toMinimap({ east, north }, yaw);
  const [right, up] = [Math.floor(turned.right), Math.floor(turned.up)];
  ctx.drawImage(
    sprite,
    MAP.size / 2 + right - Math.floor(sprite.width / 2),
    MAP.size / 2 - up - Math.floor(sprite.height / 2) - 1,
  );
}

/** Returns where an offset on the ground shows on a minimap turned so the camera's heading points up. */
export function toMinimap(
  { east, north }: { east: number; north: number },
  yaw: number,
): { right: number; up: number } {
  const [cos, sin] = [Math.cos(yaw), Math.sin(yaw)];
  return { right: east * cos - north * sin, up: east * sin + north * cos };
}

/** Returns the offset pulled in to the map's edge if it lies beyond, with the way there in degrees, or null within. */
export function withinEdge({ right, up }: { right: number; up: number }): {
  right: number;
  down: number;
  beyond: number | null;
} {
  const distance = Math.hypot(right, up);
  if (distance <= EDGE_RANGE) {
    return { right, down: -up, beyond: null };
  }
  const scale = EDGE_RANGE / distance;
  return { right: right * scale, down: -up * scale, beyond: (Math.atan2(-up, right) * 180) / Math.PI };
}

/** Returns the offset on the ground that shows at an offset on the turned minimap. */
export function fromMinimap(
  { right, up }: { right: number; up: number },
  yaw: number,
): { east: number; north: number } {
  const [cos, sin] = [Math.cos(yaw), Math.sin(yaw)];
  return { east: right * cos + up * sin, north: up * cos - right * sin };
}

// clears what lies under the mask's opaque pixels, which surround the part the client draws
function masked(ctx: CanvasRenderingContext2D, mask: ImageBitmap): void {
  ctx.save();
  ctx.globalCompositeOperation = "destination-out";
  ctx.drawImage(mask, 0, 0);
  ctx.restore();
}

function scratch(size: number): CanvasRenderingContext2D {
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d")!;
  // the client turns the map pixel by pixel, without blending
  ctx.imageSmoothingEnabled = false;
  return ctx;
}

function pixels(image: ImageBitmap): ImageData {
  const ctx = scratch(image.width);
  ctx.drawImage(image, 0, 0);
  return ctx.getImageData(0, 0, image.width, image.height);
}
