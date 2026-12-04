import type { Object3D } from "three";
import { sameTile, type Tile } from "../../../sim/tile";

/** The tiles a mesh stands on, from the south-west one. */
export interface Footprint {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

/**
 * Orders meshes by tile the way the client paints its scene, which has no depth buffer: tiles far from the camera's
 * tile first, and on each tile its meshes by slot. A mesh spanning several tiles waits for the last of them, the one
 * nearest the camera. A floor drawn without a depth test then covers whatever farther tiles put in front of it.
 */
export class TileOrder {
  private readonly entries: { readonly tiles: readonly Tile[]; readonly slot: number; readonly mesh: Object3D }[] = [];
  private slots = 1;
  private orderedFrom: Tile | null = null;

  add(footprint: Footprint, slot: number, mesh: Object3D): void {
    const tiles: Tile[] = [];
    for (let x = footprint.x; x < footprint.x + footprint.width; x++) {
      for (let y = footprint.y; y < footprint.y + footprint.height; y++) {
        tiles.push({ x, y });
      }
    }
    this.entries.push({ tiles, slot, mesh });
    this.slots = Math.max(this.slots, slot + 1);
  }

  /** Sets the meshes' render order for a camera above the tile. */
  orderFrom(camera: Tile): void {
    if (this.orderedFrom !== null && sameTile(this.orderedFrom, camera)) {
      return;
    }
    this.orderedFrom = camera;
    const distance = ({ x, y }: Tile) => (x - camera.x) ** 2 + (y - camera.y) ** 2;
    const tiles = new Map(
      this.entries.flatMap(({ tiles }) => tiles.map((tile) => [`${tile.x},${tile.y}`, tile] as const)),
    );
    // ties break by position, so tiles as far as each other keep a steady order
    const ranked = [...tiles.values()].sort((a, b) => distance(b) - distance(a) || a.x - b.x || a.y - b.y);
    const rank = new Map(ranked.map((tile, i) => [`${tile.x},${tile.y}`, i]));
    this.entries.forEach(({ tiles, slot, mesh }) => {
      const last = Math.max(...tiles.map(({ x, y }) => rank.get(`${x},${y}`)!));
      mesh.renderOrder = last * this.slots + slot;
    });
  }
}
