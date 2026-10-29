import { BoxGeometry, Group, Mesh, MeshBasicMaterial, MeshLambertMaterial, RingGeometry } from "three";
import type { GroundItem } from "../../sim/ground-items";
import type { ItemKind } from "../../sim/items";
import { groundStacks, QUARTERS } from "../ground-stacks";
import { ITEM_COLORS, PALETTE } from "../palette";
import { modelMesh, type CacheModelName, type CacheModels } from "./cache-models";
import type { Label } from "./labels";
import { Pool } from "./pool";
import type { Terrain } from "./terrain";

const ITEM_SIZE = 0.3;
const ITEM_HEIGHT = 0.12;
// the quality ring around each item, in world units
const RING_RADII = [0.19, 0.23] as const;

const ITEM_MODELS: Partial<Record<ItemKind, CacheModelName>> = {
  crackers: "crackers",
  tofu: "tofu",
  worms: "worms",
  logs: "logs",
  hammer: "hammer",
};

/**
 * Draws ground items from cache models, or as small boxes without them, each kind in its own quarter of the tile. Food
 * gets a ring of its quality color when asked.
 */
export class GroundItemsView {
  readonly group = new Group();
  private readonly items = new Pool(this.group, () => item());
  private readonly modelItems = new Pool(this.group, () => modelMesh(new BoxGeometry()));
  private readonly rings = new Pool(this.group, () => ring());

  constructor(private readonly models: CacheModels) {}

  /** Places the items and returns labels for stack counts. */
  update(ground: readonly GroundItem[], terrain: Terrain, showQuality: boolean): Label[] {
    const labels: Label[] = [];
    for (const { kind, tile, count, quality } of groundStacks(ground)) {
      const [column, row] = QUARTERS[kind];
      const at = { x: tile.x + 0.25 + column * 0.5, y: tile.y + 0.75 - row * 0.5 };
      this.place(kind, terrain, at);
      if (showQuality && quality !== null) {
        const ring = this.rings.take();
        ring.position.copy(terrain.at(at, 0.01));
        (ring.material as MeshBasicMaterial).color.set(quality);
      }
      if (count > 1) {
        labels.push({ text: String(count), at: terrain.at(at, ITEM_HEIGHT + 0.15), color: PALETTE.wall });
      }
    }
    this.items.finish();
    this.modelItems.finish();
    this.rings.finish();
    return labels;
  }

  private place(kind: ItemKind, terrain: Terrain, at: { x: number; y: number }): void {
    const name = ITEM_MODELS[kind];
    const model = name === undefined ? undefined : this.models[name];
    if (model !== undefined) {
      const mesh = this.modelItems.take();
      mesh.geometry = model;
      mesh.position.copy(terrain.at(at));
      return;
    }
    const box = this.items.take();
    box.position.copy(terrain.at(at, ITEM_HEIGHT / 2));
    (box.material as MeshLambertMaterial).color.set(ITEM_COLORS[kind]);
  }
}

function item(): Mesh {
  return new Mesh(new BoxGeometry(ITEM_SIZE, ITEM_HEIGHT, ITEM_SIZE), new MeshLambertMaterial());
}

function ring(): Mesh {
  const geometry = new RingGeometry(...RING_RADII, 24);
  geometry.rotateX(-Math.PI / 2);
  return new Mesh(geometry, new MeshBasicMaterial());
}
