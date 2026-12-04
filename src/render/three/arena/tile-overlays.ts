import {
  BufferGeometry,
  DoubleSide,
  Float32BufferAttribute,
  Group,
  LineBasicMaterial,
  LineLoop,
  Mesh,
  MeshBasicMaterial,
  type Vector3,
} from "three";
import { alphaOf, opaqueColor } from "../../../markers/marker-color";
import type { Tile } from "../../../sim/tile";
import { LOS_OPACITY, PALETTE } from "../../palette";
import { teammateTiles } from "../../tile-indicators";
import { trapOutlines } from "../../trap-outlines";
import type { DisplayOptions, Frame } from "../../view";
import type { Label } from "../labels";
import { Pool } from "../pool";
import type { Terrain } from "./terrain";

const OUTLINE_INSET = 0.04;

/**
 * Shades and outlines tiles on the floor, following its slopes: hover, the script editor's tile, the true tiles of the
 * player, teammates, runners and healers, destination, predicted path, tile markers, damaged traps and the marked LOS. Like RuneLite's
 * overlays, they draw over the whole scene.
 */
export class TileOverlays {
  readonly group = new Group();
  private readonly fills = new Pool(this.group, () => fill());
  private readonly outlines = new Pool(this.group, () => outline());

  /** Draws the frame's overlays and returns labels for the tile markers. */
  update(
    { game, player, preview, hoveredTile, editorTiles, markers, sightLines }: Frame,
    terrain: Terrain,
    options: DisplayOptions,
  ): Label[] {
    if (sightLines !== null) {
      sightLines.visible.forEach((t) => this.shade(terrain, t, options.losColor, LOS_OPACITY));
      this.outline(terrain, sightLines.origin, options.losColor);
    }
    if (options.showPathMarkers) {
      preview.landings.forEach((landing) => this.shade(terrain, landing, PALETTE.landing, 0.1));
    }
    if (options.highlightDestinationTile && preview.destination !== null) {
      this.shade(terrain, preview.destination, PALETTE.destination, 0.35);
    }
    const labels = markers.map((marker) => {
      const t = { x: marker.regionX, y: marker.regionY };
      const color = opaqueColor(marker.color);
      this.outline(terrain, t, color, alphaOf(marker.color) / 255);
      // RuneLite draws labels opaque whatever the marker's alpha
      return { text: marker.label ?? "", at: terrain.tileCenter(t, 0.3), color };
    });
    if (options.outlineDamagedTraps) {
      trapOutlines(game.traps).forEach(({ tile, color }) => this.outline(terrain, tile, color));
    }
    if (options.highlightHoveredTile && hoveredTile !== null) {
      this.outline(terrain, hoveredTile, PALETTE.wall);
    }
    for (const t of editorTiles) {
      this.shade(terrain, t, PALETTE.editorTile, 0.3);
      this.outline(terrain, t, PALETTE.editorTile);
    }
    if (options.highlightTeammateTiles) {
      teammateTiles(game, player).forEach(({ tile, color }) => this.outline(terrain, tile, color));
    }
    if (options.highlightTrueTile) {
      this.outline(terrain, player.position, PALETTE.trueTile);
    }
    if (options.showNpcTrueTiles) {
      game.runners.list.forEach((runner) => this.outline(terrain, runner.position, PALETTE.npcTrueTile));
      game.healers.list.forEach((healer) => this.outline(terrain, healer.position, PALETTE.healerTrueTile));
    }
    this.fills.finish();
    this.outlines.finish();
    return labels.filter((label) => label.text !== "");
  }

  private shade(terrain: Terrain, t: Tile, color: string, opacity: number): void {
    const mesh = this.fills.take();
    setPoints(mesh.geometry, terrain.corners(t));
    const material = mesh.material as MeshBasicMaterial;
    material.color.set(color);
    material.opacity = opacity;
  }

  // a square slightly inset from the tile's edges, so neighboring outlines stay apart
  private outline(terrain: Terrain, t: Tile, color: string, opacity = 1): void {
    const loop = this.outlines.take();
    const [near, far] = [OUTLINE_INSET, 1 - OUTLINE_INSET];
    const corner = (dx: number, dy: number) => terrain.at({ x: t.x + dx, y: t.y + dy });
    setPoints(loop.geometry, [corner(near, near), corner(far, near), corner(far, far), corner(near, far)]);
    const material = loop.material as LineBasicMaterial;
    material.color.set(color);
    material.opacity = opacity;
  }
}

// the overlays move every frame, so they are never culled by their first bounds
function fill(): Mesh {
  const geometry = cornerGeometry();
  geometry.setIndex([0, 1, 2, 0, 2, 3]);
  const mesh = new Mesh(geometry, new MeshBasicMaterial({ transparent: true, depthTest: false, side: DoubleSide }));
  mesh.frustumCulled = false;
  return mesh;
}

function outline(): LineLoop {
  const loop = new LineLoop(cornerGeometry(), new LineBasicMaterial({ transparent: true, depthTest: false }));
  // over the fills
  loop.renderOrder = 1;
  loop.frustumCulled = false;
  return loop;
}

function cornerGeometry(): BufferGeometry {
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute(new Float32Array(4 * 3), 3));
  return geometry;
}

function setPoints(geometry: BufferGeometry, points: readonly Vector3[]): void {
  const position = geometry.getAttribute("position");
  points.forEach((point, i) => position.setXYZ(i, point.x, point.y, point.z));
  position.needsUpdate = true;
}
