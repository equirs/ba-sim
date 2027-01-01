import { Group, Mesh, MeshBasicMaterial, type BufferGeometry } from "three";
import type { EggFlight } from "../../../sim/cannon/cannon";
import type { Game } from "../../../sim/game";
import { sameTile, type Tile } from "../../../sim/tile";
import type { Point } from "../../camera";
import type { MovingActor, PlaceOf } from "../../motion/interpolate";
import { ActorTurning, type TurnGoal } from "../actors/actor-turning";
import { animatedMesh, type CacheAnimations, type CacheModels } from "../models/cache-models";
import { objectGeometry } from "../client-scene";
import type { Clickable } from "../clickbox";
import type { SceneDump } from "../models/client-dump";
import type { Animator, Pose } from "../models/model-animations";
import type { Terrain } from "./terrain";

const TICK_SECONDS = 0.6;
/** The object under each launcher, which the scene dump draws. */
export const EGG_LAUNCHER_BASE_ID = 20133;
const HIDDEN = new MeshBasicMaterial({ visible: false });

/**
 * Draws the egg launcher NPCs on their tiles. A launcher faces north, as the client's dumps show before any shot, and
 * turns to each shot's target while its egg flies, then keeps that heading.
 */
export class EggLaunchers {
  readonly group = new Group();
  clickables: readonly Clickable[] = [];
  private readonly launchers: { readonly mesh: Mesh; readonly animator: Animator | null }[] = [];
  // hidden meshes in the shape of the bases, for clicks
  private bases: readonly Mesh[] = [];
  private baseShape: BufferGeometry | undefined;
  private readonly turning = new ActorTurning();

  constructor(
    private readonly models: CacheModels,
    private readonly animations: CacheAnimations,
  ) {}

  /** Makes the launchers' bases take the clicks when the region's scene dump has their shape. */
  useSceneDump(dump: SceneDump | undefined): void {
    this.baseShape = dump === undefined ? undefined : objectGeometry(dump, EGG_LAUNCHER_BASE_ID);
    this.group.remove(...this.bases);
    this.bases = [];
  }

  update(game: Game, terrain: Terrain, progress: number, placeOf: PlaceOf): void {
    const model = this.models.eggLauncher;
    if (model === undefined) {
      return;
    }
    const { eggLaunchers } = game.layout;
    while (this.launchers.length < eggLaunchers.length) {
      const launcher = animatedMesh(model, this.animations.eggLauncher);
      this.group.add(launcher.mesh);
      this.launchers.push(launcher);
    }
    this.launchers.forEach(({ mesh, animator }, i) => {
      const tile = eggLaunchers[i];
      mesh.visible = tile !== undefined;
      if (tile !== undefined) {
        const shot = game.cannon.shots.filter(({ from }) => sameTile(from, tile)).at(-1);
        mesh.position.copy(terrain.tileCenter(tile));
        mesh.rotation.y = this.turning.update(
          mesh,
          aim(game, tile, shot, (actor) => placeOf(actor, progress)),
          game.ticks + progress,
        ).radians;
        animator?.show(this.pose(game, shot, progress));
      }
    });
    this.placeBases(eggLaunchers, terrain);
    this.clickables = eggLaunchers.flatMap((tile, i) =>
      launcherClickables(tile, this.launchers[i]!.mesh, this.bases[i]),
    );
  }

  private placeBases(tiles: readonly Tile[], terrain: Terrain): void {
    const shape = this.baseShape;
    if (shape !== undefined && this.bases.length !== tiles.length) {
      this.group.remove(...this.bases);
      this.bases = tiles.map(() => new Mesh(shape, HIDDEN));
      this.group.add(...this.bases);
    }
    this.bases.forEach((base, i) => base.position.copy(terrain.tileCenter(tiles[i]!)));
  }

  // the firing animation (5426) plays from the tick a shot leaves, assumed to be the shooter's tick
  private pose(game: Game, shot: EggFlight | undefined, progress: number): Pose {
    const now = (game.ticks + progress) * TICK_SECONDS;
    const seconds = shot === undefined ? null : now - shot.firedOn * TICK_SECONDS;
    const fireSeconds = this.animations.eggLauncher?.clips.attack?.seconds;
    if (seconds !== null && fireSeconds !== undefined && seconds < fireSeconds) {
      return { clip: "attack", seconds, loop: false };
    }
    return { clip: "stand", seconds: now, loop: true };
  }
}

// only the base operates the launcher, and the NPC on it stands in without one
function launcherClickables(tile: Tile, npc: Mesh, base: Mesh | undefined): Clickable[] {
  const launcher = { kind: "launcher", tile } as const;
  return base === undefined
    ? [{ mesh: npc, target: launcher }]
    : [
        { mesh: npc, target: { kind: "launcher-npc", tile } },
        { mesh: base, target: launcher },
      ];
}

// which way a launcher turns: to its last shot's target until the egg lands, north before any shot, else where it was
function aim(game: Game, tile: Tile, shot: EggFlight | undefined, placeOf: (actor: MovingActor) => Point): TurnGoal {
  const at = { x: tile.x + 0.5, y: tile.y + 0.5 };
  if (shot === undefined) {
    return { at, faceTile: { x: at.x, y: at.y + 1 } };
  }
  return game.ticks <= shot.landsOn ? { at, faceActor: placeOf(shot.target) } : { at };
}
