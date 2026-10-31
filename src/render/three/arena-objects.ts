import {
  BoxGeometry,
  FrontSide,
  Group,
  Mesh,
  MeshBasicMaterial,
  MeshLambertMaterial,
  type BufferGeometry,
  type Material,
} from "three";
import { DEFENDER_DISPENSER_OBJECT } from "../../sim/arena-layout";
import type { TrapName } from "../../sim/commands";
import type { Game } from "../../sim/game";
import type { Tile } from "../../sim/tile";
import type { Trap } from "../../sim/trap";
import { PALETTE } from "../palette";
import { modelMesh, type CacheModels } from "./cache-models";
import type { Clickable } from "./clickbox";
import type { SceneDump } from "./client-dump";
import { objectGeometry } from "./client-scene";
import type { Label } from "./labels";
import type { Terrain } from "./terrain";

const DISPENSER_HEIGHT = 1.2;
const DEFENDER_DISPENSER_ID = 20242;
/**
 * The objects the view draws itself instead of a client dump's: the runner trap for 0, 1 and 2 charges, and the
 * defender dispenser.
 */
export const OWN_OBJECT_IDS: ReadonlySet<number> = new Set([20231, 20230, 20135, DEFENDER_DISPENSER_ID]);
const TRAP_HEIGHT = 0.25;

/** Draws the defender dispenser and the traps, whose models show their charges. Stand-ins turn red when broken. */
export class ArenaObjects {
  readonly group = new Group();
  private readonly traps = new Map<TrapName, Mesh>();
  private readonly dispenser: Mesh;
  private readonly cacheDispenser: { readonly geometry: BufferGeometry; readonly material: Material };

  constructor(private readonly models: CacheModels) {
    this.dispenser = objectMesh(models.dispenser, DISPENSER_HEIGHT, PALETTE.dispenser);
    this.cacheDispenser = { geometry: this.dispenser.geometry, material: this.dispenser.material as Material };
    this.group.add(this.dispenser);
  }

  /**
   * Draws the dispenser in the client's own lit colors when the region's scene dump has it, to match the other
   * dispensers, or else from the cache model.
   */
  useSceneDump(dump: SceneDump | undefined): void {
    const geometry = dump === undefined ? undefined : objectGeometry(dump, DEFENDER_DISPENSER_ID);
    this.dispenser.geometry = geometry ?? this.cacheDispenser.geometry;
    this.dispenser.material =
      geometry === undefined
        ? this.cacheDispenser.material
        : new MeshBasicMaterial({ vertexColors: true, side: FrontSide });
  }

  get clickables(): Clickable[] {
    const traps = [...this.traps].map(([trap, mesh]): Clickable => ({ mesh, target: { kind: "trap", trap } }));
    return [{ mesh: this.dispenser, target: { kind: "dispenser" } }, ...traps];
  }

  /** Places the objects on the ground, colors the traps and returns labels with their charges. */
  update(game: Game, terrain: Terrain): Label[] {
    place(this.dispenser, terrain, DEFENDER_DISPENSER_OBJECT);
    return (Object.entries(game.traps) as [TrapName, Trap][]).map(([name, trap]) => {
      let mesh = this.traps.get(name);
      if (mesh === undefined) {
        mesh = objectMesh(this.models.trap, TRAP_HEIGHT, PALETTE.trap);
        this.traps.set(name, mesh);
        this.group.add(mesh);
      }
      place(mesh, terrain, trap.tile);
      const color = trap.charges === 0 ? PALETTE.trapBroken : PALETTE.trap;
      const model = this.trapModel(trap.charges);
      if (model === undefined) {
        (mesh.material as MeshLambertMaterial).color.set(color);
      } else {
        mesh.geometry = model;
      }
      return { text: String(trap.charges), at: terrain.tileCenter(trap.tile, TRAP_HEIGHT + 0.3), color };
    });
  }

  private trapModel(charges: number): BufferGeometry | undefined {
    const { brokenTrap, damagedTrap, trap } = this.models;
    return [brokenTrap, damagedTrap, trap][charges];
  }
}

// a cache model, or a block of the stand-in color whose geometry rises from the ground
function objectMesh(model: BufferGeometry | undefined, height: number, color: string): Mesh {
  if (model !== undefined) {
    return modelMesh(model);
  }
  const geometry = new BoxGeometry(0.8, height, 0.8);
  geometry.translate(0, height / 2, 0);
  return new Mesh(geometry, new MeshLambertMaterial({ color }));
}

function place(mesh: Mesh, terrain: Terrain, tile: Tile): void {
  mesh.position.copy(terrain.tileCenter(tile));
  (mesh.material as Material).clippingPlanes = [terrain.undergroundClip(tile)];
}
