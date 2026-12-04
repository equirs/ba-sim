import { Group, type Mesh } from "three";
import type { EggFlight } from "../../../sim/cannon/cannon";
import type { Game } from "../../../sim/game";
import { sameTile, type Tile } from "../../../sim/tile";
import { actorAlong } from "../../motion/interpolate";
import { ActorTurning, type TurnGoal } from "../actors/actor-turning";
import { animatedMesh, type CacheAnimations, type CacheModels } from "../models/cache-models";
import type { Clickable } from "../clickbox";
import type { Animator, Pose } from "../models/model-animations";
import type { Terrain } from "./terrain";

const TICK_SECONDS = 0.6;

/**
 * Draws the egg launcher NPCs on their tiles. A launcher faces north, as the client's dumps show before any shot, and
 * turns to each shot's target while its egg flies, then keeps that heading.
 */
export class EggLaunchers {
  readonly group = new Group();
  clickables: readonly Clickable[] = [];
  private readonly launchers: { readonly mesh: Mesh; readonly animator: Animator | null }[] = [];
  private readonly turning = new ActorTurning();

  constructor(
    private readonly models: CacheModels,
    private readonly animations: CacheAnimations,
  ) {}

  update(game: Game, terrain: Terrain, progress: number): void {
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
        mesh.rotation.y = this.turning.update(mesh, aim(game, tile, shot, progress), game.ticks + progress).radians;
        animator?.show(this.pose(game, shot, progress));
      }
    });
    this.clickables = eggLaunchers.map((tile, i) => ({
      mesh: this.launchers[i]!.mesh,
      target: { kind: "egg-launcher", tile },
    }));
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

// which way a launcher turns: to its last shot's target until the egg lands, north before any shot, else where it was
function aim(game: Game, tile: Tile, shot: EggFlight | undefined, progress: number): TurnGoal {
  const at = { x: tile.x + 0.5, y: tile.y + 0.5 };
  if (shot === undefined) {
    return { at, faceTile: { x: at.x, y: at.y + 1 } };
  }
  return game.ticks <= shot.landsOn ? { at, faceActor: actorAlong(shot.target, progress) } : { at };
}
