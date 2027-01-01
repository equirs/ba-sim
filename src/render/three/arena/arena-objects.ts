import { BoxGeometry, Group, Mesh, MeshBasicMaterial, MeshLambertMaterial, type BufferGeometry } from "three";
import { COLLECTOR_CONVERTER } from "../../../sim/arena-layout";
import type { TrapName } from "../../../sim/commands/commands";
import type { Game } from "../../../sim/game";
import { LADDER, sceneObjectOf } from "../../../sim/map/scenery";
import type { Tile } from "../../../sim/tile";
import type { Trap } from "../../../sim/wave/trap";
import type { PlaceOf } from "../../motion/interpolate";
import { PALETTE } from "../../palette";
import { modelMesh, type CacheAnimations, type CacheModels } from "../models/cache-models";
import type { ClickTarget } from "../../view";
import type { Clickable } from "../clickbox";
import type { SceneDump } from "../models/client-dump";
import { objectGeometry } from "../client-scene";
import { DISPENSER_IDS, Dispensers } from "./dispensers";
import { EggHoppers } from "./egg-hoppers";
import { EGG_LAUNCHER_BASE_ID, EggLaunchers } from "./egg-launchers";
import { objectMesh, place } from "./object-placing";
import type { Terrain } from "./terrain";

const STAND_IN_BOX_HEIGHT = 1;
// the egg hopper's multiloc, which shows by the eggs loaded
const EGG_HOPPER_ID = 20267;
const COLLECTOR_CONVERTER_ID = 21250;
/**
 * The objects the view draws itself instead of a client dump's: the runner trap, dispensers, egg hoppers and ladder.
 */
export const OWN_OBJECT_IDS: ReadonlySet<number> = new Set([
  20231,
  20230,
  20135,
  ...DISPENSER_IDS,
  EGG_HOPPER_ID,
  LADDER.id,
]);

/** The scene objects the sim lists as its own click targets, which scenery leaves out so they aren't listed twice. */
export const TARGET_OBJECT_IDS: ReadonlySet<number> = new Set([
  ...OWN_OBJECT_IDS,
  COLLECTOR_CONVERTER_ID,
  EGG_LAUNCHER_BASE_ID,
]);
const TRAP_HEIGHT = 0.25;
// the clickable objects the scene dump draws
const DUMPED_TARGETS: readonly { readonly tile: Tile; readonly objectId: number; readonly target: ClickTarget }[] = [
  { tile: COLLECTOR_CONVERTER, objectId: COLLECTOR_CONVERTER_ID, target: { kind: "converter" } },
];

/**
 * Draws the dispensers, the egg launcher NPCs, the traps, whose models show their charges, and the ladder. Stand-ins turn
 * red when broken.
 */
export class ArenaObjects {
  readonly group = new Group();
  private readonly traps = new Map<TrapName, Mesh>();
  private readonly dispensers: Dispensers;
  private readonly launchers: EggLaunchers;
  private readonly hoppers: EggHoppers;
  // hidden meshes in the shape of the dumped objects, for clicks
  private readonly dumpedTargets: readonly (Clickable & { readonly tile: Tile; readonly objectId: number })[];
  // only drawn from a cache model
  private readonly ladder: Mesh | null;

  constructor(
    private readonly models: CacheModels,
    animations: CacheAnimations,
  ) {
    this.dispensers = new Dispensers(models, animations);
    this.launchers = new EggLaunchers(models, animations);
    this.hoppers = new EggHoppers(models);
    this.dumpedTargets = DUMPED_TARGETS.map((object) => ({
      ...object,
      mesh: new Mesh(standInBox(), new MeshBasicMaterial({ visible: false })),
    }));
    this.group.add(this.dispensers.group, this.launchers.group, this.hoppers.group);
    this.group.add(...this.dumpedTargets.map(({ mesh }) => mesh));
    this.ladder = models.ladder === undefined ? null : modelMesh(models.ladder);
    if (this.ladder !== null) {
      this.group.add(this.ladder);
    }
  }

  /** Draws the dispensers in the client's own lit colors when the region's scene dump has them. */
  useSceneDump(dump: SceneDump | undefined): void {
    this.dispensers.useSceneDump(dump);
    this.launchers.useSceneDump(dump);
    for (const { mesh, objectId } of this.dumpedTargets) {
      mesh.geometry = (dump === undefined ? undefined : objectGeometry(dump, objectId)) ?? standInBox();
    }
  }

  get clickables(): Clickable[] {
    const traps = [...this.traps].map(([trap, mesh]): Clickable => ({ mesh, target: { kind: "trap", trap } }));
    const ladder = this.ladder === null ? [] : [{ mesh: this.ladder, target: sceneObjectOf(LADDER) }];
    return [
      ...this.dispensers.clickables,
      ...this.launchers.clickables,
      ...this.hoppers.clickables,
      ...this.dumpedTargets.map(({ mesh, target }) => ({ mesh, target })),
      ...traps,
      ...ladder,
    ];
  }

  /** Places the objects on the ground and colors the traps. */
  update(game: Game, terrain: Terrain, progress: number, placeOf: PlaceOf): void {
    this.dispensers.update(game, terrain, progress);
    if (this.ladder !== null) {
      place(this.ladder, terrain, LADDER.tile);
    }
    for (const { mesh, tile } of this.dumpedTargets) {
      mesh.position.copy(terrain.tileCenter(tile));
    }
    this.launchers.update(game, terrain, progress, placeOf);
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

// a block on the object's tile, for clicks when the scene dump has no model
function standInBox(): BoxGeometry {
  const geometry = new BoxGeometry(1, STAND_IN_BOX_HEIGHT, 1);
  geometry.translate(0, STAND_IN_BOX_HEIGHT / 2, 0);
  return geometry;
}
