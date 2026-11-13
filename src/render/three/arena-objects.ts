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
import {
  ATTACKER_DISPENSER_OBJECT,
  COLLECTOR_CONVERTER,
  DEFENDER_DISPENSER_OBJECT,
  HEALER_DISPENSER_OBJECT,
  LADDER,
} from "../../sim/arena-layout";
import type { TrapName } from "../../sim/commands";
import type { Game } from "../../sim/game";
import type { Tile } from "../../sim/tile";
import type { Trap } from "../../sim/trap";
import { PALETTE } from "../palette";
import { modelMesh, type CacheAnimations, type CacheModels } from "./cache-models";
import type { ClickTarget } from "../view";
import type { Clickable } from "./clickbox";
import type { SceneDump } from "./client-dump";
import { objectGeometry } from "./client-scene";
import { EggHoppers } from "./egg-hoppers";
import { EggLaunchers } from "./egg-launchers";
import type { Terrain } from "./terrain";

const DISPENSER_HEIGHT = 1.2;
const STAND_IN_BOX_HEIGHT = 1;
const DEFENDER_DISPENSER_ID = 20242;
const HEALER_DISPENSER_ID = 20243;
// the egg hopper's multiloc, which shows by the eggs loaded
const EGG_HOPPER_ID = 20267;
const LADDER_ID = 20194;
const ATTACKER_DISPENSER_ID = 20241;
const COLLECTOR_CONVERTER_ID = 21250;
const EGG_LAUNCHER_ID = 20133;
/**
 * The objects the view draws itself instead of a client dump's: the runner trap for 0, 1 and 2 charges, the dispensers
 * players can click, the egg hoppers, and the ladder, which the dumps have no model for.
 */
export const OWN_OBJECT_IDS: ReadonlySet<number> = new Set([
  20231,
  20230,
  20135,
  DEFENDER_DISPENSER_ID,
  HEALER_DISPENSER_ID,
  EGG_HOPPER_ID,
  LADDER_ID,
]);

/** The scene objects the sim lists as its own click targets, which scenery leaves out so they aren't listed twice. */
export const TARGET_OBJECT_IDS: ReadonlySet<number> = new Set([
  ...OWN_OBJECT_IDS,
  ATTACKER_DISPENSER_ID,
  COLLECTOR_CONVERTER_ID,
  EGG_LAUNCHER_ID,
]);
const TRAP_HEIGHT = 0.25;
// the clickable objects the scene dump draws
const DUMPED_TARGETS: readonly { readonly tile: Tile; readonly objectId: number; readonly target: ClickTarget }[] = [
  { tile: COLLECTOR_CONVERTER, objectId: COLLECTOR_CONVERTER_ID, target: { kind: "converter" } },
  { tile: ATTACKER_DISPENSER_OBJECT, objectId: ATTACKER_DISPENSER_ID, target: { kind: "attacker-dispenser" } },
];

/**
 * Draws the dispensers, the egg launcher NPCs, the traps, whose models show their charges, and the ladder. Stand-ins turn
 * red when broken.
 */
export class ArenaObjects {
  readonly group = new Group();
  private readonly traps = new Map<TrapName, Mesh>();
  private readonly dispenser: DispenserMesh;
  private readonly healerDispenser: DispenserMesh;
  private readonly launchers: EggLaunchers;
  private readonly hoppers: EggHoppers;
  // hidden meshes in the shape of the dumped objects, for clicks
  private readonly dumpedTargets: readonly (Clickable & { readonly tile: Tile; readonly objectId: number })[];
  // only drawn from a cache model, since it does nothing
  private readonly ladder: Mesh | null;

  constructor(
    private readonly models: CacheModels,
    private readonly animations: CacheAnimations,
  ) {
    this.dispenser = dispenserMesh(models.dispenser, PALETTE.dispenser, DEFENDER_DISPENSER_ID);
    this.healerDispenser = dispenserMesh(models.healerDispenser, PALETTE.healerDispenser, HEALER_DISPENSER_ID);
    this.launchers = new EggLaunchers(models, animations);
    this.hoppers = new EggHoppers(models);
    this.dumpedTargets = DUMPED_TARGETS.map((object) => ({
      ...object,
      mesh: new Mesh(standInBox(), new MeshBasicMaterial({ visible: false })),
    }));
    this.group.add(this.dispenser.mesh, this.healerDispenser.mesh, this.launchers.group, this.hoppers.group);
    this.group.add(...this.dumpedTargets.map(({ mesh }) => mesh));
    this.ladder = models.ladder === undefined ? null : modelMesh(models.ladder);
    if (this.ladder !== null) {
      this.group.add(this.ladder);
    }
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
    for (const { mesh, objectId } of this.dumpedTargets) {
      mesh.geometry = (dump === undefined ? undefined : objectGeometry(dump, objectId)) ?? standInBox();
    }
  }

  get clickables(): Clickable[] {
    const traps = [...this.traps].map(([trap, mesh]): Clickable => ({ mesh, target: { kind: "trap", trap } }));
    return [
      { mesh: this.dispenser.mesh, target: { kind: "dispenser" } },
      { mesh: this.healerDispenser.mesh, target: { kind: "healer-dispenser" } },
      ...this.launchers.clickables,
      ...this.hoppers.clickables,
      ...this.dumpedTargets.map(({ mesh, target }) => ({ mesh, target })),
      ...traps,
    ];
  }

  /** Places the objects on the ground and colors the traps. */
  update(game: Game, terrain: Terrain, progress: number): void {
    place(this.dispenser.mesh, terrain, DEFENDER_DISPENSER_OBJECT);
    place(this.healerDispenser.mesh, terrain, HEALER_DISPENSER_OBJECT);
    if (this.ladder !== null) {
      place(this.ladder, terrain, LADDER);
    }
    for (const { mesh, tile } of this.dumpedTargets) {
      mesh.position.copy(terrain.tileCenter(tile));
    }
    this.launchers.update(game, terrain, progress);
    this.hoppers.update(game, terrain);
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

// a block on the object's tile, for clicks when the scene dump has no model
function standInBox(): BoxGeometry {
  const geometry = new BoxGeometry(1, STAND_IN_BOX_HEIGHT, 1);
  geometry.translate(0, STAND_IN_BOX_HEIGHT / 2, 0);
  return geometry;
}

function place(mesh: Mesh, terrain: Terrain, tile: Tile): void {
  mesh.position.copy(terrain.tileCenter(tile));
  (mesh.material as Material).clippingPlanes = [terrain.undergroundClip(tile)];
}
