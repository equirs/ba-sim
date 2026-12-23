import {
  AlwaysStencilFunc,
  BoxGeometry,
  Group,
  type Material,
  Mesh,
  MeshLambertMaterial,
  NotEqualStencilFunc,
  ReplaceStencilOp,
} from "three";
import type { GroundItem } from "../../../sim/items/ground-items";
import { isEgg, isFood, type ItemKind } from "../../../sim/items/items";
import type { Tile } from "../../../sim/tile";
import type { TileLabels } from "../../motion/count-labels";
import { groundStacks, PILE_MODELS, pileLayers } from "../../motion/ground-stacks";
import { ITEM_COLORS, PALETTE } from "../../palette";
import { modelMesh, type CacheModelName, type CacheModels } from "../models/cache-models";
import type { Clickable } from "../clickbox";
import type { Label } from "../labels";
import { Pool } from "../pool";
import type { Terrain } from "../arena/terrain";

const ITEM_SIZE = 0.3;
const ITEM_HEIGHT = 0.12;
// world units between the count labels of the kinds on a tile
const LABEL_SPACING = 0.2;
const TILE_LABEL_LIFT = 0.15;
// the stencil values that tell piles apart, from 1
const STENCIL_VALUES = 255;

const ITEM_MODELS: Partial<Record<ItemKind, CacheModelName>> = {
  "red-egg": "redEgg",
  "green-egg": "greenEgg",
  "blue-egg": "blueEgg",
  crackers: "crackers",
  tofu: "tofu",
  worms: "worms",
  logs: "logs",
  hammer: "hammer",
  "kebbit-claws": "kebbitClaws",
  "black-dhide-vambraces": "blackDhideVambraces",
  tinderbox: "tinderbox",
  "jogre-bones": "jogreBones",
};

/**
 * Draws ground items at their tile's center as the client does, from cache models or as small boxes without them. A
 * pile draws at most three kinds' models.
 */
export class GroundItemsView {
  readonly group = new Group();
  private readonly items = new Pool(this.group, () => item());
  private readonly modelItems = new Pool(this.group, () => modelMesh(new BoxGeometry()));
  private shown: Clickable[] = [];

  constructor(private readonly models: CacheModels) {}

  /** The item models drawn last frame, each standing for its tile's pile. */
  get clickables(): readonly Clickable[] {
    return this.shown;
  }

  /**
   * Places the items and returns their labels: the tile labels, then each kind's count. Eggs never get a kind's count,
   * and food doesn't once tile labels count it.
   */
  update(ground: readonly GroundItem[], terrain: Terrain, tiles: TileLabels): Label[] {
    const { labels: tileLabels, foodLabeled } = tiles;
    const labels: Label[] = tileLabels.map(({ tile, runs }) => ({
      runs,
      small: true,
      counts: true,
      at: terrain.tileCenter(tile, ITEM_HEIGHT + TILE_LABEL_LIFT),
    }));
    const kindsOnTile = new Map<string, number>();
    this.shown = [];
    const stacks = groundStacks(ground);
    const layers = pileLayers(stacks);
    const piles = new Map<string, number>();
    for (const stack of stacks) {
      const { kind, tile, count } = stack;
      const key = `${tile.x},${tile.y}`;
      const index = kindsOnTile.get(key) ?? 0;
      kindsOnTile.set(key, index + 1);
      const layer = layers.get(stack);
      if (layer !== undefined) {
        const pile = piles.get(key) ?? (piles.size % STENCIL_VALUES) + 1;
        piles.set(key, pile);
        const mesh = this.place(kind, terrain, tile);
        paintInPile(mesh, pile, layer);
        this.shown.push({ mesh, target: { kind: "ground-items", tile }, item: kind });
      }
      if (count > 1 && !isEgg(kind) && !(foodLabeled && isFood(kind))) {
        labels.push({
          text: String(count),
          at: terrain.tileCenter(tile, ITEM_HEIGHT + 0.15 + index * LABEL_SPACING),
          color: PALETTE.wall,
        });
      }
    }
    this.items.finish();
    this.modelItems.finish();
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

// the client paints a pile from the bottom up, so each model covers those below it. Drawn top first here, each model
// marks its pixels with the pile's stencil value, and the models below skip them.
function paintInPile(mesh: Mesh, pile: number, layer: number): void {
  const material = mesh.material as Material;
  // ahead of other models, which draw from 0
  mesh.renderOrder = layer - PILE_MODELS;
  material.stencilWrite = true;
  material.stencilRef = pile;
  material.stencilFunc = layer === 0 ? AlwaysStencilFunc : NotEqualStencilFunc;
  material.stencilZPass = ReplaceStencilOp;
}

function item(): Mesh {
  return new Mesh(new BoxGeometry(ITEM_SIZE, ITEM_HEIGHT, ITEM_SIZE), new MeshLambertMaterial());
}
