import { type BufferGeometry, Group, type Mesh } from "three";
import { ROLES, type Game, type Role } from "../../sim/game";
import type { Player } from "../../sim/player";
import { positionAlong } from "../interpolate";
import { PALETTE } from "../palette";
import { animatedMesh, type CacheAnimations, type CacheModelName, type CacheModels } from "./cache-models";
import { Facings, facing } from "./coordinates";
import type { Animator } from "./model-animations";
import { Pool } from "./pool";
import { capsule } from "./stand-ins";
import type { Terrain } from "./terrain";
import { UnitPoses } from "./unit-poses";

const PLAYER_HEIGHT = 1.6;

// each role's player model, which wears the role's icon
const ROLE_MODELS: Record<Role, CacheModelName> = {
  defender: "defenderPlayer",
  attacker: "attackerPlayer",
  healer: "healerPlayer",
  collector: "collectorPlayer",
};

/**
 * Draws each player from their role's cache model, animated when the export has its animations, or as a capsule
 * without one. The defender holds the Imcando hammer when it is equipped.
 */
export class Players {
  readonly group = new Group();
  private readonly pools: Record<Role, Pool<Mesh>>;
  private readonly animators = new WeakMap<Mesh, Animator>();
  private readonly hammers = new WeakMap<Mesh, Mesh>();
  private readonly poses = new UnitPoses();
  private readonly facings = new Facings();

  constructor(
    private readonly models: CacheModels,
    private readonly animations: CacheAnimations,
  ) {
    this.pools = Object.fromEntries(
      ROLES.map((role) => [role, new Pool(this.group, () => this.create(role))]),
    ) as Record<Role, Pool<Mesh>>;
  }

  /** Moves each player to where they are partway through the tick. */
  update(game: Game, terrain: Terrain, progress: number): void {
    for (const { player, role } of game.participants) {
      const mesh = this.pools[role].take();
      const steps = player.stepsThisTick;
      mesh.position.copy(terrain.at(positionAlong(player.previousPosition, steps, progress)));
      mesh.rotation.y = this.turn(player);
      const hammer = this.hammers.get(mesh);
      if (hammer !== undefined) {
        hammer.visible = game.options.hammerEquipped;
      }
      const clips = this.animations[ROLE_MODELS[role]]?.clips;
      if (clips !== undefined) {
        const pose = this.poses.player(game, player, progress, clips);
        [mesh, hammer].forEach((part) => part !== undefined && this.animators.get(part)?.show(pose));
      }
    }
    ROLES.forEach((role) => this.pools[role].finish());
  }

  // toward the tile the player turned to face, else the way they last stepped
  private turn(player: Player): number {
    const { facing: faced, stepsThisTick: steps, previousPosition } = player;
    if (faced !== null) {
      return facing(faced.x - player.position.x, faced.y - player.position.y);
    }
    return this.facings.along(player, steps.at(-2) ?? previousPosition, steps.at(-1) ?? previousPosition);
  }

  private create(role: Role): Mesh {
    const name = ROLE_MODELS[role];
    const model = this.models[name];
    if (model === undefined) {
      return capsule(0.3, PLAYER_HEIGHT, PALETTE.player);
    }
    const body = this.animated(model, name);
    const hammer = this.models.imcandoHammer;
    if (role === "defender" && hammer !== undefined) {
      const held = this.animated(hammer, "imcandoHammer");
      body.add(held);
      this.hammers.set(body, held);
    }
    return body;
  }

  private animated(model: BufferGeometry, name: CacheModelName): Mesh {
    const { mesh, animator } = animatedMesh(model, this.animations[name]);
    if (animator !== null) {
      this.animators.set(mesh, animator);
    }
    return mesh;
  }
}
