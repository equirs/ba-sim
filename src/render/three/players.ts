import { type BufferGeometry, Group, type Mesh } from "three";
import { ROLES, type Game, type Role } from "../../sim/game";
import type { ActorStacks } from "../actor-stacks";
import type { Point } from "../camera";
import type { Player } from "../../sim/player";
import { interactionActor } from "../../sim/interactions";
import { actorAlong, positionAlong } from "../interpolate";
import { PALETTE } from "../palette";
import { animatedMesh, type CacheAnimations, type CacheModelName, type CacheModels } from "./cache-models";
import type { Clickable } from "./clickbox";
import { ActorTurning, stepAt, type TurnGoal } from "./actor-turning";
import { AlchGraphics } from "./alch-graphics";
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
  /** Each player's model this frame, which an item can be used on. */
  clickables: readonly Clickable[] = [];
  private readonly pools: Record<Role, Pool<Mesh>>;
  private readonly animators = new WeakMap<Mesh, Animator>();
  private readonly hammers = new WeakMap<Mesh, Mesh>();
  private readonly poses = new UnitPoses();
  private readonly turning = new ActorTurning();
  private readonly alchGraphics: AlchGraphics;

  constructor(
    private readonly models: CacheModels,
    private readonly animations: CacheAnimations,
  ) {
    this.alchGraphics = new AlchGraphics(models, animations);
    this.group.add(this.alchGraphics.group);
    this.pools = Object.fromEntries(
      ROLES.map((role) => [role, new Pool(this.group, () => this.create(role))]),
    ) as Record<Role, Pool<Mesh>>;
  }

  /** Moves each player to where they are partway through the tick, hiding those under another actor's still stack. */
  update(game: Game, terrain: Terrain, progress: number, stacks: ActorStacks): void {
    const clickables: Clickable[] = [];
    const bodies = new Map<Player, Mesh>();
    for (const [index, { player, role }] of game.participants.entries()) {
      const mesh = this.pools[role].take();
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
      const clips = this.animations[ROLE_MODELS[role]]?.clips;
      if (clips !== undefined) {
        const pose = this.poses.player(game.ticks + progress, player, clips, turn);
        [mesh, hammer].forEach((part) => part !== undefined && this.animators.get(part)?.show(pose));
      }
    }
    ROLES.forEach((role) => this.pools[role].finish());
    this.alchGraphics.update(bodies, game.ticks + progress);
    this.clickables = clickables;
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
