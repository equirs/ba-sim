import { BoxGeometry, Group, Mesh, MeshBasicMaterial, MeshLambertMaterial, RingGeometry } from "three";
import type { GroundItem } from "../../sim/ground-items";
import { isEgg, type ItemKind } from "../../sim/items";
import type { Tile } from "../../sim/tile";
import { eggLabels, groundStacks } from "../ground-stacks";
import { ITEM_COLORS, PALETTE } from "../palette";
import { modelMesh, type CacheModelName, type CacheModels } from "./cache-models";
import type { Clickable } from "./clickbox";
import type { Label } from "./labels";
import { Pool } from "./pool";
import type { Terrain } from "./terrain";

const ITEM_SIZE = 0.3;
const ITEM_HEIGHT = 0.12;
// the quality ring around the first kind on a tile, in world units, and how much wider each further kind's ring is
const RING_RADII = [0.19, 0.23] as const;
const RING_STEP = 0.06;
// world units between the count labels of the kinds on a tile
const LABEL_SPACING = 0.2;
const EGG_LABEL_LIFT = 0.15;

const ITEM_MODELS: Partial<Record<ItemKind, CacheModelName>> = {
  "red-egg": "redEgg",
  "green-egg": "greenEgg",
  "blue-egg": "blueEgg",
  crackers: "crackers",
  tofu: "tofu",
  worms: "worms",
  logs: "logs",
  hammer: "hammer",
};

/**
 * Draws ground items at their tile's center as the client does, from cache models or as small boxes without them.
 * Food gets a ring of its quality color when asked.
 */
export class GroundItemsView {
  readonly group = new Group();
  private readonly items = new Pool(this.group, () => item());
  private readonly modelItems = new Pool(this.group, () => modelMesh(new BoxGeometry()));
  private readonly rings = new Pool(this.group, () => ring());
  private shown: Clickable[] = [];

  constructor(private readonly models: CacheModels) {}

  /** The item models drawn last frame, each standing for its tile's pile. */
  get clickables(): readonly Clickable[] {
    return this.shown;
  }

  /** Places the items and returns labels for stack counts, with egg counts only for a viewer who collects them. */
  update(
    ground: readonly GroundItem[],
    terrain: Terrain,
    show: { readonly quality: boolean; readonly eggCounts: boolean },
  ): Label[] {
    const labels: Label[] = [];
    const kindsOnTile = new Map<string, number>();
    this.shown = [];
    for (const { kind, tile, count, quality } of groundStacks(ground)) {
      const key = `${tile.x},${tile.y}`;
      const index = kindsOnTile.get(key) ?? 0;
      kindsOnTile.set(key, index + 1);
      this.shown.push({ mesh: this.place(kind, terrain, tile), target: { kind: "ground-items", tile }, item: kind });
      if (show.quality && quality !== null) {
        const ring = this.rings.take();
        ring.position.copy(terrain.tileCenter(tile, 0.01));
        ring.scale.setScalar(1 + (index * RING_STEP) / RING_RADII[0]);
        (ring.material as MeshBasicMaterial).color.set(quality);
      }
      if (count > 1 && !isEgg(kind)) {
        labels.push({
          text: String(count),
          at: terrain.tileCenter(tile, ITEM_HEIGHT + 0.15 + index * LABEL_SPACING),
          color: PALETTE.wall,
        });
      }
    }
    this.items.finish();
    this.modelItems.finish();
    this.rings.finish();
    if (show.eggCounts) {
      for (const { tile, runs } of eggLabels(ground)) {
        labels.push({ runs, small: true, at: terrain.tileCenter(tile, ITEM_HEIGHT + EGG_LABEL_LIFT) });
      }
    }
    return labels;
  }

  private place(kind: ItemKind, terrain: Terrain, tile: Tile): Mesh {
    const name = ITEM_MODELS[kind];
    const model = name === undefined ? undefined : this.models[name];
    if (model !== undefined) {
      const mesh = this.modelItems.take();
      mesh.geometry = model;
      mesh.position.copy(terrain.tileCenter(tile));
      return mesh;
    }
    const box = this.items.take();
    box.position.copy(terrain.tileCenter(tile, ITEM_HEIGHT / 2));
    (box.material as MeshLambertMaterial).color.set(ITEM_COLORS[kind]);
    return box;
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
