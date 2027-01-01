import { type BufferGeometry, Group, type Mesh } from "three";
import type { Game, Participant, Role } from "../../../sim/game";
import type { ActorStacks } from "../../actor-stacks";
import type { Player } from "../../../sim/player/player";
import { playerMotion } from "../../motion/player-motion";
import { PALETTE } from "../../palette";
import { PlayerLoadouts, BODY_ACTIONS, type Outfit } from "./player-loadouts";
import { LazyModels, type GearModel, type LoadState } from "../models/lazy-models";
import { PetRockStick } from "../effects/pet-rock-stick";
import { StallGraphics } from "../effects/stall-graphics";
import { AttackGraphics } from "../effects/attack-graphics";
import { animatedMesh, type RoleModels } from "../models/cache-models";
import type { ClientAssets } from "../client-assets";
import type { Clickable } from "../clickbox";
import { ActorTurning } from "./actor-turning";
import { AlchGraphics } from "../effects/alch-graphics";
import { drawInClientOrder, prioritiesOf } from "../models/face-order";
import type { Animator, Clip, ClipName, ModelAnimations } from "../models/model-animations";
import { Pool } from "../pool";
import { PLAYER_LIFT } from "./actor-anchor";
import type { NpcMotions } from "./npc-motions";
import { playedClip, playerStarts, type PlayedClip } from "./played-clips";
import { playerTurnGoal } from "./player-turn-goal";
import { capsule } from "./stand-ins";
import type { Terrain } from "../arena/terrain";
import { UnitPoses } from "./unit-poses";
import { setOpacity } from "../effects/fade";

const PLAYER_HEIGHT = 1.6;
// the NPC model the Uri transform turns a player into
const URI_MODEL = "uri-emote";

/** The model a player wears this frame: their role's without gear, or their outfit's once loaded. */
interface WornModel {
  readonly key: string;
  readonly geometry: BufferGeometry | undefined;
  readonly animations: ModelAnimations | undefined;
}

/**
 * Draws each player dressed in their role's icon and gear, or as a capsule without the game's art. A player keeps the
 * last model while the next one loads, and wears the action's model during one that changes what they hold.
 */
export class Players {
  readonly group = new Group();
  /** Each player's model this frame, which an item can be used on. */
  clickables: readonly Clickable[] = [];
  /** Each player's model this frame. */
  bodies: ReadonlyMap<Player, Mesh> = new Map();
  // a pool per model, by role or loadout file
  private readonly pools = new Map<string, Pool<Group>>();
  private readonly drawn = new WeakMap<Group, Mesh>();
  private readonly animators = new WeakMap<Mesh, Animator>();
  // each player's last model, worn while the next one loads
  private readonly lastWorn = new WeakMap<Player, WornModel>();
  private readonly poses = new UnitPoses();
  private readonly turning = new ActorTurning();
  private readonly alchGraphics: AlchGraphics;
  private readonly stallGraphics: StallGraphics;
  private readonly petRockStick: PetRockStick;
  private readonly attackGraphics: AttackGraphics;
  private readonly loadouts: PlayerLoadouts;
  private readonly lazyModels: LazyModels;
  private readonly roles: RoleModels;

  constructor(
    {
      models,
      animations,
      roles,
      loadModel,
      loadRig,
    }: Pick<ClientAssets, "models" | "animations" | "roles" | "loadModel" | "loadRig">,
    private readonly npcs: NpcMotions,
  ) {
    this.roles = roles;
    this.alchGraphics = new AlchGraphics(models, animations);
    this.group.add(this.alchGraphics.group);
    this.loadouts = new PlayerLoadouts(loadModel, loadRig);
    this.lazyModels = new LazyModels(loadModel);
    this.stallGraphics = new StallGraphics(this.loadouts, this.lazyModels);
    this.petRockStick = new PetRockStick(this.lazyModels);
    this.group.add(this.petRockStick.group);
    this.group.add(this.stallGraphics.group);
    this.attackGraphics = new AttackGraphics(this.lazyModels);
    this.group.add(this.attackGraphics.group);
  }

  /** Moves each player to where they are partway through the tick, hiding those under another actor's still stack. */
  update(game: Game, terrain: Terrain, progress: number, stacks: ActorStacks): void {
    const clickables: Clickable[] = [];
    const placeOf = this.npcs.places(game);
    const bodies = new Map<Player, Mesh>();
    for (const [index, { player, role }] of game.participants.entries()) {
      const { worn, played } = this.shownModel(game, { player, role }, game.ticks + progress);
      const group = this.pool(worn).take();
      // players draw after the rest of the scene, in turn, so each one's depth is in place for the next
      group.renderOrder = 1 + index;
      const mesh = this.drawn.get(group)!;
      mesh.visible = stacks.drawn.has(player);
      setOpacity(mesh, stacks.opacity(player));
      bodies.set(player, mesh);
      clickables.push({ mesh, target: { kind: "player", index }, lines: stacks.lines(player) });
      const motion = playerMotion(player, game.ticks, progress);
      mesh.position.copy(terrain.underActor(motion.at, PLAYER_LIFT));
      const turn = this.turning.update(
        player,
        playerTurnGoal(game, player, motion, (actor) => placeOf(actor, progress)),
        game.ticks + progress,
      );
      mesh.rotation.y = turn.radians;
      const clips = worn.animations?.clips;
      if (clips !== undefined) {
        const moving = { ...turn, pace: motion.pace };
        this.animators.get(mesh)?.show(this.poses.player(game.ticks + progress, player, { clips, played }, moving));
      }
    }
    this.pools.forEach((pool) => pool.finish());
    this.alchGraphics.update(bodies, game.ticks + progress);
    this.stallGraphics.update(bodies, game.ticks + progress);
    this.attackGraphics.update(game, bodies, game.ticks + progress);
    this.petRockStick.update(bodies, terrain, game.ticks + progress);
    this.clickables = clickables;
    this.bodies = bodies;
  }

  // the clip the player shows, and the model that plays it
  private shownModel(
    game: Game,
    { player, role }: Pick<Participant, "player" | "role">,
    ticks: number,
  ): { readonly worn: WornModel; readonly played: PlayedClip | null } {
    const holdsHammer = role === "defender" && game.options.hammerEquipped;
    const outfit = { role, equipment: player.equipment, holdsHammer };
    const worn = this.wornModel(player, outfit);
    const actionModel = (name: ClipName) => {
      const loaded = this.actionLoad(name, outfit);
      return loaded === "loading" ? null : loaded;
    };
    const clipOf = (name: ClipName): Clip | undefined =>
      (actionModel(name)?.model.animations ?? worn.animations)?.clips[name];
    const played = playedClip(playerStarts(game, player), clipOf, ticks);
    const body = played === null || player.health.dead ? null : actionModel(played.clip);
    return { worn: body === null ? worn : { key: body.key, ...body.model }, played };
  }

  private wornModel(player: Player, outfit: Outfit): WornModel {
    const loaded = this.loadouts.modelFor(outfit);
    if (loaded === "loading") {
      return this.lastWorn.get(player) ?? this.roleModel(outfit.role);
    }
    const worn = loaded === null ? this.roleModel(outfit.role) : { key: loaded.key, ...loaded.model };
    this.lastWorn.set(player, worn);
    return worn;
  }

  private roleModel(role: Role): WornModel {
    const model = this.roles[role];
    return { key: role, geometry: model?.geometry, animations: model?.animations };
  }

  // the model of a Skill Cape emote, an action with its own body (e.g. preach) or the Uri transform, which turns any
  // player into Uri
  private actionLoad(name: ClipName, outfit: Outfit): LoadState<GearModel> {
    if (name === "uri") {
      return this.lazyModels.get([URI_MODEL]);
    }
    if (name === "skillcape") {
      return this.loadouts.emoteFor(outfit);
    }
    const action = BODY_ACTIONS.find((each) => each === name);
    return action === undefined ? null : this.loadouts.actionFor(action, outfit);
  }

  private pool(worn: WornModel): Pool<Group> {
    let pool = this.pools.get(worn.key);
    if (pool === undefined) {
      pool = new Pool(this.group, () => this.create(worn));
      this.pools.set(worn.key, pool);
    }
    return pool;
  }

  private create({ geometry, animations }: WornModel): Group {
    const group = new Group();
    const body =
      geometry === undefined ? capsule(0.3, PLAYER_HEIGHT, PALETTE.player) : this.animated(geometry, animations);
    group.add(body);
    if (prioritiesOf(body.geometry) !== undefined) {
      drawInClientOrder(body);
    }
    this.drawn.set(group, body);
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
