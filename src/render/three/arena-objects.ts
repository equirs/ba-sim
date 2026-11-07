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
} from "../../sim/arena-layout";
import type { TrapName } from "../../sim/commands";
import type { Game } from "../../sim/game";
import type { Tile } from "../../sim/tile";
import type { Trap } from "../../sim/trap";
import { PALETTE } from "../palette";
import { animatedMesh, modelMesh, type CacheAnimations, type CacheModels } from "./cache-models";
import type { ClickTarget } from "../view";
import type { Clickable } from "./clickbox";
import type { SceneDump } from "./client-dump";
import { objectGeometry } from "./client-scene";
import { facing } from "./coordinates";
import type { Animator } from "./model-animations";
import type { Terrain } from "./terrain";

const DISPENSER_HEIGHT = 1.2;
const COLLECTOR_BOX_HEIGHT = 1;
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
const TICK_SECONDS = 0.6;

/**
 * Draws the dispensers, the egg launcher NPCs, and the traps, whose models show their charges. Stand-ins turn red when
 * broken.
 */
export class ArenaObjects {
  readonly group = new Group();
  private readonly traps = new Map<TrapName, Mesh>();
  private readonly dispenser: DispenserMesh;
  private readonly healerDispenser: DispenserMesh;
  private readonly launchers: { readonly mesh: Mesh; readonly animator: Animator | null }[] = [];
  private launcherClickables: Clickable[] = [];
  private readonly collectorBoxes = new Map<string, Clickable>();

  constructor(
    private readonly models: CacheModels,
    private readonly animations: CacheAnimations,
  ) {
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
      ...this.launcherClickables,
      ...this.collectorBoxes.values(),
      ...traps,
    ];
  }

  /** Places the objects on the ground and colors the traps. */
  update(game: Game, terrain: Terrain, progress: number): void {
    place(this.dispenser.mesh, terrain, DEFENDER_DISPENSER_OBJECT);
    place(this.healerDispenser.mesh, terrain, HEALER_DISPENSER_OBJECT);
    this.placeLaunchers(game, terrain, progress);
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

  // the launchers have no aim to show yet, so they face the arena as they do between shots in the client's dumps
  private placeLaunchers(game: Game, terrain: Terrain, progress: number): void {
    this.placeCollectorBoxes(game, terrain);
    const model = this.models.eggLauncher;
    if (model === undefined) {
      return;
    }
    const { eggLaunchers } = game.layout;
    while (this.launchers.length < eggLaunchers.length) {
      const launcher = animatedMesh(model, this.animations.eggLauncher);
      launcher.mesh.rotation.y = facing(0, 1);
      this.group.add(launcher.mesh);
      this.launchers.push(launcher);
    }
    this.launchers.forEach(({ mesh, animator }, i) => {
      const tile = eggLaunchers[i];
      mesh.visible = tile !== undefined;
      if (tile !== undefined) {
        mesh.position.copy(terrain.tileCenter(tile));
        animator?.show({ clip: "stand", seconds: (game.ticks + progress) * TICK_SECONDS, loop: true });
      }
    });
    this.launcherClickables = eggLaunchers.map((tile, i) => ({
      mesh: this.launchers[i]!.mesh,
      target: { kind: "egg-launcher", tile },
    }));
  }

  // the scene dump draws these objects, so the boxes only add what a click hits
  private placeCollectorBoxes(game: Game, terrain: Terrain): void {
    const hoppers = game.layout.eggHoppers.map((tile): [Tile, ClickTarget] => [tile, { kind: "egg-hopper", tile }]);
    const objects: [Tile, ClickTarget][] = [
      ...hoppers,
      [COLLECTOR_CONVERTER, { kind: "converter" }],
      [ATTACKER_DISPENSER_OBJECT, { kind: "attacker-dispenser" }],
    ];
    for (const [tile, target] of objects) {
      const key = `${tile.x},${tile.y}`;
      if (!this.collectorBoxes.has(key)) {
        const mesh = new Mesh(new BoxGeometry(1, COLLECTOR_BOX_HEIGHT, 1), new MeshBasicMaterial({ visible: false }));
        mesh.position.copy(terrain.tileCenter(tile));
        mesh.position.y += COLLECTOR_BOX_HEIGHT / 2;
        this.group.add(mesh);
        this.collectorBoxes.set(key, { mesh, target });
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
