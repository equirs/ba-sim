import { type BufferGeometry, Group, type Mesh } from "three";
import type { Game, Role } from "../../sim/game";
import type { ActorStacks } from "../actor-stacks";
import type { Point } from "../camera";
import type { Player } from "../../sim/player";
import { interactionActor } from "../../sim/interactions";
import { actorAlong, positionAlong } from "../interpolate";
import { PALETTE } from "../palette";
import { AttackerLoadouts } from "./attacker-loadouts";
import {
  animatedMesh,
  type CacheAnimations,
  type CacheModelName,
  type CacheModels,
  type ModelLoader,
} from "./cache-models";
import type { Clickable } from "./clickbox";
import { ActorTurning, stepAt, type TurnGoal } from "./actor-turning";
import { AlchGraphics } from "./alch-graphics";
import type { Animator, ModelAnimations } from "./model-animations";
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

/** The model a player wears this frame: their role's, or a loadout's once loaded. */
interface WornModel {
  readonly key: string;
  readonly geometry: BufferGeometry | undefined;
  readonly animations: ModelAnimations | undefined;
  readonly role: Role;
}

/**
 * Draws each player from their role's cache model, animated when the export has its animations, or as a capsule
 * without one. An attacker wears their loadout's model once it loads. The defender holds the Imcando hammer when it is
 * equipped.
 */
export class Players {
  readonly group = new Group();
  /** Each player's model this frame, which an item can be used on. */
  clickables: readonly Clickable[] = [];
  /** Each player's model this frame. */
  bodies: ReadonlyMap<Player, Mesh> = new Map();
  // a pool per model, by role or loadout file
  private readonly pools = new Map<string, Pool<Mesh>>();
  private readonly animators = new WeakMap<Mesh, Animator>();
  private readonly hammers = new WeakMap<Mesh, Mesh>();
  private readonly poses = new UnitPoses();
  private readonly turning = new ActorTurning();
  private readonly alchGraphics: AlchGraphics;
  private readonly loadouts: AttackerLoadouts;

  constructor(
    private readonly models: CacheModels,
    private readonly animations: CacheAnimations,
    loadModel: ModelLoader,
  ) {
    this.alchGraphics = new AlchGraphics(models, animations);
    this.group.add(this.alchGraphics.group);
    this.loadouts = new AttackerLoadouts(loadModel);
  }

  /** Moves each player to where they are partway through the tick, hiding those under another actor's still stack. */
  update(game: Game, terrain: Terrain, progress: number, stacks: ActorStacks): void {
    const clickables: Clickable[] = [];
    const bodies = new Map<Player, Mesh>();
    for (const [index, { player, role }] of game.participants.entries()) {
      const worn = this.wornModel(player, role);
      const mesh = this.pool(worn).take();
      mesh.visible = stacks.drawn.has(player);
      bodies.set(player, mesh);
      clickables.push({ mesh, target: { kind: "player", index }, lines: stacks.lines(player) });
      const steps = player.stepsThisTick;
      const at = positionAlong(player.previousPosition, steps, progress);
      mesh.position.copy(terrain.at(at));
      const turn = this.turning.update(player, turnGoal(game, player, at, progress), game.ticks + progress);
      mesh.rotation.y = turn.radians;
      const hammer = this.hammers.get(mesh);
      if (hammer !== undefined) {
        hammer.visible = game.options.hammerEquipped;
      }
      const clips = worn.animations?.clips;
      if (clips !== undefined) {
        const pose = this.poses.player(game.ticks + progress, player, clips, turn);
        [mesh, hammer].forEach((part) => part !== undefined && this.animators.get(part)?.show(pose));
      }
    }
    this.pools.forEach((pool) => pool.finish());
    this.alchGraphics.update(bodies, game.ticks + progress);
    this.clickables = clickables;
    this.bodies = bodies;
  }

  private wornModel(player: Player, role: Role): WornModel {
    const loadout = role === "attacker" ? this.loadouts.modelFor(player.equipment) : null;
    if (loadout !== null) {
      return { key: loadout.file, ...loadout.model, role };
    }
    const name = ROLE_MODELS[role];
    return { key: role, geometry: this.models[name], animations: this.animations[name], role };
  }

  private pool(worn: WornModel): Pool<Mesh> {
    let pool = this.pools.get(worn.key);
    if (pool === undefined) {
      pool = new Pool(this.group, () => this.create(worn));
      this.pools.set(worn.key, pool);
    }
    return pool;
  }

  private create({ geometry, animations, role }: WornModel): Mesh {
    if (geometry === undefined) {
      return capsule(0.3, PLAYER_HEIGHT, PALETTE.player);
    }
    const body = this.animated(geometry, animations);
    const hammer = this.models.imcandoHammer;
    if (role === "defender" && hammer !== undefined) {
      const held = this.animated(hammer, this.animations.imcandoHammer);
      body.add(held);
      this.hammers.set(body, held);
    }
    return body;
  }

  private animated(geometry: BufferGeometry, animations: ModelAnimations | undefined): Mesh {
    const { mesh, animator } = animatedMesh(geometry, animations);
    if (animator !== null) {
      this.animators.set(mesh, animator);
    }
    return mesh;
  }
}

// the tile the player turned to face, else who they walk to use an item on, else the way they step
function turnGoal(game: Game, player: Player, at: Point, progress: number): TurnGoal {
  const { facing, interaction, previousPosition, stepsThisTick } = player;
  const actor = interaction === null ? null : interactionActor(game, interaction);
  return {
    at,
    faceTile: facing === null ? null : { x: facing.x + 0.5, y: facing.y + 0.5 },
    faceActor: actor === null ? null : actorAlong(actor, progress),
    step: stepAt(previousPosition, stepsThisTick, progress),
  };
}
