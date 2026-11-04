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
import { DEFENDER_DISPENSER_OBJECT, HEALER_DISPENSER_OBJECT } from "../../sim/arena-layout";
import type { TrapName } from "../../sim/commands";
import type { Game } from "../../sim/game";
import type { Tile } from "../../sim/tile";
import type { Trap } from "../../sim/trap";
import { PALETTE } from "../palette";
import { modelMesh, type CacheModels } from "./cache-models";
import type { Clickable } from "./clickbox";
import type { SceneDump } from "./client-dump";
import { objectGeometry } from "./client-scene";
import type { Terrain } from "./terrain";

const DISPENSER_HEIGHT = 1.2;
const DEFENDER_DISPENSER_ID = 20242;
const HEALER_DISPENSER_ID = 20243;
/**
 * The objects the view draws itself instead of a client dump's: the runner trap for 0, 1 and 2 charges, and the
 * dispensers players can click.
 */
export const OWN_OBJECT_IDS: ReadonlySet<number> = new Set([
  20231,
  20230,
  20135,
  DEFENDER_DISPENSER_ID,
  HEALER_DISPENSER_ID,
]);
const TRAP_HEIGHT = 0.25;

/** Draws the dispensers and the traps, whose models show their charges. Stand-ins turn red when broken. */
export class ArenaObjects {
  readonly group = new Group();
  private readonly traps = new Map<TrapName, Mesh>();
  private readonly dispenser: DispenserMesh;
  private readonly healerDispenser: DispenserMesh;

  constructor(private readonly models: CacheModels) {
    this.dispenser = dispenserMesh(models.dispenser, PALETTE.dispenser, DEFENDER_DISPENSER_ID);
    this.healerDispenser = dispenserMesh(models.healerDispenser, PALETTE.healerDispenser, HEALER_DISPENSER_ID);
    this.group.add(this.dispenser.mesh, this.healerDispenser.mesh);
  }

  /**
   * Draws the dispensers in the client's own lit colors when the region's scene dump has them, to match the other
   * dispensers, or else from the cache models.
   */
  useSceneDump(dump: SceneDump | undefined): void {
    for (const { mesh, objectId, cache } of [this.dispenser, this.healerDispenser]) {
      const geometry = dump === undefined ? undefined : objectGeometry(dump, objectId);
      mesh.geometry = geometry ?? cache.geometry;
      mesh.material =
        geometry === undefined ? cache.material : new MeshBasicMaterial({ vertexColors: true, side: FrontSide });
    }
  }

  get clickables(): Clickable[] {
    const traps = [...this.traps].map(([trap, mesh]): Clickable => ({ mesh, target: { kind: "trap", trap } }));
    return [
      { mesh: this.dispenser.mesh, target: { kind: "dispenser" } },
      { mesh: this.healerDispenser.mesh, target: { kind: "healer-dispenser" } },
      ...traps,
    ];
  }

  /** Places the objects on the ground and colors the traps. */
  update(game: Game, terrain: Terrain): void {
    place(this.dispenser.mesh, terrain, DEFENDER_DISPENSER_OBJECT);
    place(this.healerDispenser.mesh, terrain, HEALER_DISPENSER_OBJECT);
    for (const [name, trap] of Object.entries(game.traps) as [TrapName, Trap][]) {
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
    }
  }

  private trapModel(charges: number): BufferGeometry | undefined {
    const { brokenTrap, damagedTrap, trap } = this.models;
    return [brokenTrap, damagedTrap, trap][charges];
  }
}

interface DispenserMesh {
  readonly mesh: Mesh;
  readonly objectId: number;
  readonly cache: { readonly geometry: BufferGeometry; readonly material: Material };
}

function dispenserMesh(model: BufferGeometry | undefined, color: string, objectId: number): DispenserMesh {
  const mesh = objectMesh(model, DISPENSER_HEIGHT, color);
  return { mesh, objectId, cache: { geometry: mesh.geometry, material: mesh.material as Material } };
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
