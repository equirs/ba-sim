import { type BufferGeometry, Group, Mesh } from "three";
import type { Game, Role } from "../../../sim/game";
import type { ActorStacks } from "../../actor-stacks";
import type { Point } from "../../camera";
import type { Player } from "../../../sim/player/player";
import { type ActionAnimation, showsWithCape } from "../../../sim/player/appearance";
import { interactionActor } from "../../../sim/commands/target-tiles";
import { actorAlong, positionAlong } from "../../motion/interpolate";
import { PALETTE } from "../../palette";
import { AttackerLoadouts, BODY_ACTIONS } from "./attacker-loadouts";
import { LazyModels, type GearModel, type LoadState } from "../models/lazy-models";
import type { RigLoader } from "../models/rig/rig-loader";
import { PetRockStick } from "../effects/pet-rock-stick";
import { StallGraphics } from "../effects/stall-graphics";
import {
  animatedMesh,
  type CacheAnimations,
  type CacheModelName,
  type CacheModels,
  type ModelLoader,
} from "../models/cache-models";
import type { Clickable } from "../clickbox";
import { ActorTurning, stepAt, type TurnGoal } from "./actor-turning";
import { AlchGraphics } from "../effects/alch-graphics";
import { drawInClientOrder, prioritiesOf } from "../models/face-order";
import type { Animator, ModelAnimations } from "../models/model-animations";
import { Pool } from "../pool";
import { PLAYER_LIFT } from "./actor-anchor";
import { capsule } from "./stand-ins";
import type { Terrain } from "../arena/terrain";
import { UnitPoses } from "./unit-poses";
import { setOpacity } from "../effects/fade";

const PLAYER_HEIGHT = 1.6;
const TICK_SECONDS = 0.6;
// the NPC model the Uri transform turns a player into
const URI_MODEL = "uri-emote";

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
  /** Whether the defender's Imcando hammer joins the model. */
  readonly holdsHammer: boolean;
}

/** A player's drawn model: the body, which a group draws in turn with its depth and any held hammer. */
interface DrawnModel {
  readonly body: Mesh;
  readonly hammer: Mesh | null;
}

/**
 * Draws each player from their role's cache model, animated when the export has its animations, or as a capsule
 * without one. An attacker wears their loadout's model once it loads, keeping the last one meanwhile, and the emote's
 * model during a Skill Cape emote. The defender holds the Imcando hammer when it is equipped.
 */
export class Players {
  readonly group = new Group();
  /** Each player's model this frame, which an item can be used on. */
  clickables: readonly Clickable[] = [];
  /** Each player's model this frame. */
  bodies: ReadonlyMap<Player, Mesh> = new Map();
  // a pool per model, by role or loadout file
  private readonly pools = new Map<string, Pool<Group>>();
  private readonly drawn = new WeakMap<Group, DrawnModel>();
  private readonly animators = new WeakMap<Mesh, Animator>();
  // each player's last model, worn while the next one loads
  private readonly lastWorn = new WeakMap<Player, WornModel>();
  private readonly poses = new UnitPoses();
  private readonly turning = new ActorTurning();
  private readonly alchGraphics: AlchGraphics;
  private readonly stallGraphics: StallGraphics;
  private readonly petRockStick: PetRockStick;
  private readonly loadouts: AttackerLoadouts;
  private readonly lazyModels: LazyModels;

  constructor(
    private readonly models: CacheModels,
    private readonly animations: CacheAnimations,
    { loadModel, loadRig }: { readonly loadModel: ModelLoader; readonly loadRig: RigLoader },
  ) {
    this.alchGraphics = new AlchGraphics(models, animations);
    this.group.add(this.alchGraphics.group);
    this.loadouts = new AttackerLoadouts(loadModel, loadRig);
    this.lazyModels = new LazyModels(loadModel);
    this.stallGraphics = new StallGraphics(this.loadouts, this.lazyModels);
    this.petRockStick = new PetRockStick(this.lazyModels);
    this.group.add(this.petRockStick.group);
    this.group.add(this.stallGraphics.group);
  }

  /** Moves each player to where they are partway through the tick, hiding those under another actor's still stack. */
  update(game: Game, terrain: Terrain, progress: number, stacks: ActorStacks): void {
    const clickables: Clickable[] = [];
    const bodies = new Map<Player, Mesh>();
    for (const [index, { player, role }] of game.participants.entries()) {
      const worn = this.wornModel(player, role, game.ticks + progress);
      const group = this.pool(worn).take();
      // players draw after the rest of the scene, in turn, so each one's depth is in place for the next
      group.renderOrder = 1 + index;
      const { body: mesh, hammer } = this.drawn.get(group)!;
      mesh.visible = stacks.drawn.has(player);
      [mesh, hammer].forEach((part) => part !== null && setOpacity(part, stacks.opacity(player)));
      bodies.set(player, mesh);
      clickables.push({ mesh, target: { kind: "player", index }, lines: stacks.lines(player) });
      const steps = player.stepsThisTick;
      const at = positionAlong(player.previousPosition, steps, progress);
      mesh.position.copy(terrain.underActor(at, PLAYER_LIFT));
      const turn = this.turning.update(player, turnGoal(game, player, at, progress), game.ticks + progress);
      mesh.rotation.y = turn.radians;
      if (hammer !== null) {
        hammer.visible = game.options.hammerEquipped;
      }
      const clips = worn.animations?.clips;
      if (clips !== undefined) {
        const pose = this.poses.player(game.ticks + progress, player, clips, turn);
        [mesh, hammer].forEach((part) => part !== null && this.animators.get(part)?.show(pose));
      }
    }
    this.pools.forEach((pool) => pool.finish());
    this.alchGraphics.update(bodies, game.ticks + progress);
    this.stallGraphics.update(bodies, game.ticks + progress);
    this.petRockStick.update(bodies, terrain, game.ticks + progress);
    this.clickables = clickables;
    this.bodies = bodies;
  }

  private wornModel(player: Player, role: Role, ticks: number): WornModel {
    const emote = this.emoteModel(player, role, ticks);
    if (emote !== null) {
      return { key: emote.key, ...emote.model, holdsHammer: false };
    }
    const loadout = role === "attacker" ? this.loadouts.modelFor(player.equipment) : null;
    if (loadout === "loading") {
      return this.lastWorn.get(player) ?? this.roleModel(role);
    }
    const worn = loadout === null ? this.roleModel(role) : { key: loadout.key, ...loadout.model, holdsHammer: false };
    this.lastWorn.set(player, worn);
    return worn;
  }

  private roleModel(role: Role): WornModel {
    const name = ROLE_MODELS[role];
    const holdsHammer = role === "defender";
    return { key: role, geometry: this.models[name], animations: this.animations[name], holdsHammer };
  }

  // the model of a Skill Cape emote, an action with its own body (e.g. preach) or the Uri transform while it plays
  private emoteModel(player: Player, role: Role, ticks: number): GearModel | null {
    const action = player.appearance.animation;
    const shown = action !== null && showsWithCape(action, player.equipment.get("cape")?.kind);
    const loaded = shown ? this.emoteLoad(action.kind, player, role) : null;
    const emote = loaded === "loading" ? null : loaded;
    const clip = action === null ? undefined : emote?.model.animations?.clips[action.kind];
    const seconds = action === null ? 0 : (ticks - action.tick) * TICK_SECONDS;
    return clip !== undefined && seconds >= 0 && seconds < clip.seconds ? emote : null;
  }

  // the Uri transform turns any player into Uri, and the attacker's loadouts have the rest
  private emoteLoad(kind: ActionAnimation, player: Player, role: Role): LoadState<GearModel> {
    if (kind === "uri") {
      return this.lazyModels.get([URI_MODEL]);
    }
    if (role !== "attacker") {
      return null;
    }
    if (kind === "skillcape") {
      return this.loadouts.emoteFor(player.equipment);
    }
    const action = BODY_ACTIONS.find((each) => each === kind);
    return action === undefined ? null : this.loadouts.actionFor(action, player.equipment);
  }

  private pool(worn: WornModel): Pool<Group> {
    let pool = this.pools.get(worn.key);
    if (pool === undefined) {
      pool = new Pool(this.group, () => this.create(worn));
      this.pools.set(worn.key, pool);
    }
    return pool;
  }

  private create({ geometry, animations, holdsHammer }: WornModel): Group {
    const group = new Group();
    const body =
      geometry === undefined ? capsule(0.3, PLAYER_HEIGHT, PALETTE.player) : this.animated(geometry, animations);
    group.add(body);
    if (prioritiesOf(body.geometry) !== undefined) {
      drawInClientOrder(body);
    }
    const hammerModel = this.models.imcandoHammer;
    let hammer: Mesh | null = null;
    if (holdsHammer && geometry !== undefined && hammerModel !== undefined) {
      hammer = this.animated(hammerModel, this.animations.imcandoHammer);
      // after the body's depth, so the body hides it where it stands in front
      hammer.renderOrder = 2;
      body.add(hammer);
    }
    this.drawn.set(group, { body, hammer });
    return group;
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
  const { interaction, previousPosition, stepsThisTick } = player;
  const { facing } = player.appearance;
  const actor = interaction === null ? null : interactionActor(game, interaction);
  return {
    at,
    faceTile: facing === null ? null : { x: facing.x + 0.5, y: facing.y + 0.5 },
    faceActor: actor === null ? null : actorAlong(actor, progress),
    step: stepAt(previousPosition, stepsThisTick, progress),
  };
}
