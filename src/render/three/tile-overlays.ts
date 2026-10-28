import { BufferGeometry, Group, LineBasicMaterial, LineLoop, Mesh, MeshBasicMaterial, PlaneGeometry } from "three";
import { opaqueColor, type TileMarker } from "../../markers/tile-markers";
import type { Tile } from "../../sim/tile";
import { PALETTE } from "../palette";
import type { DisplayOptions, Frame } from "../view";
import { toWorld } from "./coordinates";
import type { Label } from "./labels";
import { Pool } from "./pool";

// just above the floor, so overlays don't flicker against it
const OVERLAY_HEIGHT = 0.02;
const OUTLINE_INSET = 0.04;

/**
 * Shades and outlines tiles on the floor: hover, the player's and runners' true tiles, destination, predicted path and
 * tile markers.
 */
export class TileOverlays {
  readonly group = new Group();
  private readonly fills = new Pool(this.group, () => fill());
  private readonly outlines = new Pool(this.group, () => outline());

  /** Draws the frame's overlays and returns labels for the tile markers. */
  update({ game, preview, hoveredTile }: Frame, markers: readonly TileMarker[], options: DisplayOptions): Label[] {
    if (options.showPredictedPath) {
      preview.landings.forEach((landing) => this.shade(landing, PALETTE.landing, 0.1));
    }
    if (preview.destination !== null) {
      this.shade(preview.destination, PALETTE.destination, 0.35);
    }
    const labels = markers.map((marker) => {
      const t = { x: marker.regionX, y: marker.regionY };
      this.outline(t, opaqueColor(marker.color));
      return { text: marker.label ?? "", at: toWorld({ x: t.x + 0.5, y: t.y + 0.5 }, 0.3), color: opaqueColor(marker.color) };
    });
    if (hoveredTile !== null) {
      this.outline(hoveredTile, PALETTE.wall);
    }
    this.outline(game.defender.position, PALETTE.trueTile);
    if (options.showNpcTrueTiles) {
      game.runners.list.forEach((runner) => this.outline(runner.position, PALETTE.npcTrueTile));
    }
    this.fills.finish();
    this.outlines.finish();
    return labels.filter((label) => label.text !== "");
  }

  private shade(t: Tile, color: string, opacity: number): void {
    const mesh = this.fills.take();
    mesh.position.copy(toWorld({ x: t.x + 0.5, y: t.y + 0.5 }, OVERLAY_HEIGHT));
    const material = mesh.material as MeshBasicMaterial;
    material.color.set(color);
    material.opacity = opacity;
  }

  private outline(t: Tile, color: string): void {
    const loop = this.outlines.take();
    loop.position.copy(toWorld({ x: t.x + 0.5, y: t.y + 0.5 }, OVERLAY_HEIGHT * 2));
    (loop.material as LineBasicMaterial).color.set(color);
  }
}

function fill(): Mesh {
  const geometry = new PlaneGeometry(1, 1);
  geometry.rotateX(-Math.PI / 2);
  return new Mesh(geometry, new MeshBasicMaterial({ transparent: true, depthWrite: false }));
}

// a square around the tile's center, slightly inset so neighboring outlines stay apart
function outline(): LineLoop {
  const half = 0.5 - OUTLINE_INSET;
  const corners = [toWorld({ x: -half, y: -half }), toWorld({ x: half, y: -half }), toWorld({ x: half, y: half }), toWorld({ x: -half, y: half })];
  return new LineLoop(new BufferGeometry().setFromPoints(corners), new LineBasicMaterial());
}
