import { sharpPixelRatio } from "../css-scale";
import {
  Box3,
  DirectionalLight,
  HemisphereLight,
  type Mesh,
  MeshBasicMaterial,
  PerspectiveCamera,
  Raycaster,
  Scene,
  Vector2,
  Vector3,
  WebGLRenderer,
} from "three";
import { ActorStacks } from "../actor-stacks";
import type { Command, Target, UseOn } from "../../sim/commands/commands";
import type { Game } from "../../sim/game";
import { targetTile } from "../../sim/commands/interactions";
import type { CollisionMap } from "../../sim/map/collision-map";
import type { Player } from "../../sim/player/player";
import { sameTile, type Tile } from "../../sim/tile";
import type { Point } from "../camera";
import { positionAlong } from "../motion/interpolate";
import { PALETTE } from "../palette";
import type { ActorAnchor, ClickTarget, DisplayOptions, Frame, GameView, OverheadNpc, PlayerAnchor } from "../view";
import { actorAnchor, modelHeight, pointAbove } from "./actors/actor-anchor";
import { ArenaObjects, TARGET_OBJECT_IDS } from "./arena/arena-objects";
import type { CacheAnimations, CacheModels, ModelLoader } from "./models/cache-models";
import type { RigLoader } from "./models/rig/rig-loader";
import { updateTextureCycle } from "./models/model-textures";
import type { ObjectNames, ObjectSizes, SceneDump } from "./models/client-dump";
import { hopperEggLabels, tileLabels } from "../motion/count-labels";
import { showsChunkLines } from "../chunk-lines";
import { clickTargetOf } from "../click-targets";
import { type Clickable, inClickbox, toCanvas, uniqueTargets } from "./clickbox";
import { tileOf } from "./coordinates";
import { GroundItemsView } from "./effects/ground-items";
import { sceneClickables } from "./scene-clickables";
import { LabelLayer } from "./labels";
import { indicatedTiles } from "../tile-indicators";
import { ScreenShapeLayer } from "./screen-shapes";
import { ModelOutlines } from "./models/model-outlines";
import { hidesDead } from "../entity-hider";
import { bindCameraDrag, OrbitCamera } from "./orbit-camera";
import { Terrain } from "./arena/terrain";
import { TileOverlays } from "./arena/tile-overlays";
import { Players } from "./actors/players";
import { arenaParts, buildShownArena, type ShownArena } from "./arena/shown-arena";
import { Units } from "./actors/units";

/**
 * Assets from the game, on the dev server only: cache models and their animations, and by region terrain and scenes
 * dumped from the client.
 */
export interface ClientAssets {
  readonly models: CacheModels;
  readonly animations: CacheAnimations;
  /** Loads models the view only needs sometimes, e.g. an attacker's loadouts. */
  readonly loadModel: ModelLoader;
  readonly loadRig: RigLoader;
  readonly terrains: ReadonlyMap<number, Terrain>;
  readonly scenes: ReadonlyMap<number, SceneDump>;
  readonly objectSizes: ObjectSizes;
  readonly objectNames: ObjectNames;
}

// writes the arena objects' depth alone, so they hide the units behind them
const HOPPER_LABEL_HEIGHT = 1.1;
const DEPTH_ONLY = new MeshBasicMaterial({ colorWrite: false });
// a player's logical height in fine units, and how far above it Attack Timer draws
const PLAYER_LOGICAL_HEIGHT = 200;
const ATTACK_TIMER_ABOVE = 20;

/**
 * Draws the game in 3D with Three.js, from a camera orbiting the defender. It draws the arena in the client's tile
 * order, then the units, players and items. The floor never hides those, so its bumps can't cut off their feet.
 * RuneLite-style tile overlays go over everything.
 */
export class SceneRenderer implements GameView {
  private readonly renderer: WebGLRenderer;
  private readonly arenaScene = withLights(new Scene());
  private readonly scene = withLights(new Scene());
  private readonly overlayScene = new Scene();
  private readonly camera = new PerspectiveCamera(45, 1, 0.1, 200);
  private readonly orbit: OrbitCamera;
  private readonly labels: LabelLayer;
  private readonly shapes: ScreenShapeLayer;
  private readonly units: Units;
  private readonly players: Players;
  private readonly items: GroundItemsView;
  private readonly objects: ArenaObjects;
  private readonly overlays = new TileOverlays();
  private readonly outlines = new ModelOutlines();
  private arena: ShownArena | null = null;
  private lastFrameTime: number | null = null;

  constructor(
    readonly canvas: HTMLCanvasElement,
    private readonly options: DisplayOptions,
    private readonly assets: ClientAssets,
  ) {
    const { models, animations, loadModel, loadRig } = assets;
    this.orbit = new OrbitCamera(options);
    this.units = new Units(models, animations);
    this.players = new Players(models, animations, { loadModel, loadRig });
    this.items = new GroundItemsView(models);
    this.objects = new ArenaObjects(models, animations);
    // the stencil lets the top of a ground item pile cover the models under it
    this.renderer = new WebGLRenderer({ canvas, antialias: true, stencil: true });
    this.renderer.autoClear = false;
    this.renderer.localClippingEnabled = true;
    this.renderer.setClearColor(PALETTE.void);
    this.shapes = new ScreenShapeLayer(canvas);
    this.labels = new LabelLayer(canvas.parentElement ?? document.body);
    this.scene.add(this.players.group, this.units.group, this.items.group, this.objects.group);
    this.overlayScene.add(this.overlays.group);
    bindCameraDrag(canvas, this.orbit);
  }

  render(frame: Frame): void {
    const { game, progress } = frame;
    const size = this.resize();
    const now = performance.now();
    // a long gap (e.g. after the view was hidden) shouldn't spin the camera
    const seconds = Math.min((now - (this.lastFrameTime ?? now)) / 1000, 0.1);
    this.lastFrameTime = now;
    // the client's textures scroll on its own clock, even while the wave is paused
    updateTextureCycle(now);
    this.orbit.turnByKeys(frame.cameraTurn, seconds);
    const { player } = frame;
    const arena = this.showArena(game.map, game.region);
    arena.chunkLines.visible = showsChunkLines(this.options.chunkLines, game, player);
    const { terrain } = arena;
    const at = positionAlong(player.previousPosition, player.stepsThisTick, progress);
    const focus = this.orbit.follow(terrain.cameraFocus(at, this.orbit.focusHeight), seconds);
    this.camera.position.copy(this.orbit.positionFor(focus));
    // past straight down with the expanded pitch limit, a look-at would spin the view
    this.camera.rotation.copy(this.orbit.rotation());
    this.camera.fov = this.orbit.fieldOfView();
    this.camera.updateProjectionMatrix();
    this.objects.update(game, terrain, progress);
    const stacks = new ActorStacks(game, player, this.options);
    const labels = [
      ...this.overlays.update(frame, terrain, this.options),
      ...this.items.update(game.ground.seenBy(player, game.ticks), terrain, tileLabels(game, player, this.options)),
      ...(this.options.showHopperEggs
        ? hopperEggLabels(game, player).map(({ tile, runs }) => ({
            runs,
            small: true,
            at: terrain.tileCenter(tile, HOPPER_LABEL_HEIGHT),
          }))
        : []),
      ...this.units.update({
        game,
        terrain,
        progress,
        player,
        stacks,
        options: this.options,
      }),
    ];
    this.players.update(game, terrain, progress, stacks);
    this.arena?.order?.orderFrom(tileOf(this.camera.position));
    this.renderer.clear();
    this.renderer.render(this.arenaScene, this.camera);
    this.renderer.clearDepth();
    this.renderArenaObjectsDepth();
    this.renderer.render(this.scene, this.camera);
    this.renderer.render(this.overlayScene, this.camera);
    const outlines = frame.highlights.map((highlight) => ({ ...highlight, meshes: this.meshesOf(highlight.target) }));
    this.outlines.draw(this.renderer, this.camera, outlines, size);
    const sources = { camera: this.camera, size, terrain, meshesOf: (t: UseOn) => this.meshesOf(t) };
    this.shapes.draw(indicatedTiles(frame), frame.objectMarkers, sources);
    this.labels.show(labels, this.camera, size);
  }

  // an item's own model in its pile, or the model of anything else, scenery included
  private meshesOf(target: UseOn): Mesh[] {
    if (target.kind === "ground-item") {
      return this.items.clickables
        .filter(({ item, target: pile }) => {
          return item === target.item && pile.kind === "ground-items" && sameTile(pile.tile, target.tile);
        })
        .map(({ mesh }) => mesh);
    }
    const key = JSON.stringify(target);
    return [...this.drawnClickables(), ...(target.kind === "object" ? this.scenery() : [])]
      .filter((clickable) => JSON.stringify(clickable.target) === key)
      .map(({ mesh }) => mesh);
  }

  /** Returns the tile where a ray from the camera through the point meets the ground. */
  tileAt(point: Point): Tile | null {
    const { clientWidth: width, clientHeight: height } = this.canvas;
    const pointer = new Vector2((point.x / width) * 2 - 1, 1 - (point.y / height) * 2);
    const raycaster = new Raycaster();
    raycaster.setFromCamera(pointer, this.camera);
    const ground = (this.arena?.terrain ?? Terrain.FLAT).intersect(raycaster.ray);
    return ground === null ? null : tileOf(ground);
  }

  /**
   * Returns the targets whose models' clickboxes hold the point. The client draws far tiles first and lists the last
   * drawn on top, so nearer targets come first, and objects before the items on their tile.
   */
  targetsAt(point: Point): ClickTarget[] {
    const size = { width: this.canvas.clientWidth, height: this.canvas.clientHeight };
    const hits = [...this.drawnClickables(), ...this.scenery()]
      .filter(({ mesh }) => mesh.visible && inClickbox(mesh, this.camera, size, point))
      .map((hit, order) => ({ ...hit, order, distance: hit.mesh.position.distanceTo(this.camera.position) }))
      .sort((a, b) => a.distance - b.distance || a.order - b.order);
    return uniqueTargets(hits);
  }

  npcAnchors(game: Game, player: Player): ReadonlyMap<OverheadNpc, ActorAnchor> {
    const size = { width: this.canvas.clientWidth, height: this.canvas.clientHeight };
    const anchors = new Map<OverheadNpc, ActorAnchor>();
    const npcs: OverheadNpc[] = [...game.npcOrder(player), ...game.combat.fighter.list, ...game.combat.ranger.list];
    for (const npc of npcs.filter((each) => !hidesDead(each, this.options.hideDeadNpcs))) {
      const body = this.units.body(npc);
      const anchor = body === undefined ? null : actorAnchor(body, this.units.height(npc), this.camera, size);
      if (anchor !== null) {
        anchors.set(npc, anchor);
      }
    }
    return anchors;
  }

  playerAnchors(): ReadonlyMap<Player, PlayerAnchor> {
    const size = { width: this.canvas.clientWidth, height: this.canvas.clientHeight };
    const anchors = new Map<Player, PlayerAnchor>();
    for (const [player, body] of this.players.bodies) {
      const anchor = body.visible ? actorAnchor(body, modelHeight(body), this.camera, size) : null;
      const aboveHead = pointAbove(body, PLAYER_LOGICAL_HEIGHT + ATTACK_TIMER_ABOVE, this.camera, size);
      if (anchor !== null && aboveHead !== null) {
        anchors.set(player, { ...anchor, aboveHead });
      }
    }
    return anchors;
  }

  private drawnClickables(): Clickable[] {
    return [...this.units.clickables, ...this.players.clickables, ...this.objects.clickables, ...this.items.clickables];
  }

  private scenery(): readonly Clickable[] {
    const arena = this.arena;
    const dump = arena === null ? undefined : this.assets.scenes.get(arena.region);
    if (arena === null || dump === undefined) {
      return [];
    }
    arena.scenery ??= sceneClickables(dump, this.assets.objectNames, this.assets.objectSizes, TARGET_OBJECT_IDS);
    return arena.scenery;
  }

  clickPoint(command: Command, game: Game): Point | null {
    if (command.type !== "walk" && command.type !== "interact") {
      return null;
    }
    const terrain = this.arena?.terrain ?? Terrain.FLAT;
    const world =
      command.type === "walk" ? terrain.tileCenter(command.target) : this.targetCenter(command.target, game, terrain);
    const size = { width: this.canvas.clientWidth, height: this.canvas.clientHeight };
    const point = toCanvas(world, this.camera, size);
    return point !== null && point.x >= 0 && point.y >= 0 && point.x < size.width && point.y < size.height
      ? point
      : null;
  }

  // the center of the target's model when one is drawn, or else of its tile
  private targetCenter(target: Target, game: Game, terrain: Terrain): Vector3 {
    const key = JSON.stringify(clickTargetOf(target, game.layout.scenery));
    const drawn = this.drawnClickables().find((clickable) => JSON.stringify(clickable.target) === key);
    return drawn === undefined
      ? terrain.tileCenter(targetTile(game, target))
      : new Box3().setFromObject(drawn.mesh, true).getCenter(new Vector3());
  }

  zoom(notches: number): void {
    this.orbit.zoom(notches);
  }

  faceYaw(yaw: number): void {
    this.orbit.yaw = yaw;
  }

  cameraYaw(): number {
    return this.orbit.yaw;
  }

  setShown(shown: boolean): void {
    this.lastFrameTime = null;
    this.canvas.hidden = !shown;
    this.labels.root.hidden = !shown;
    this.shapes.canvas.hidden = !shown;
  }

  /** Shows the region's arena and returns it. */
  private showArena(map: CollisionMap, region: number): ShownArena {
    if (this.arena?.region === region) {
      return this.arena;
    }
    if (this.arena !== null) {
      this.arenaScene.remove(...arenaParts(this.arena));
    }
    this.arena = buildShownArena(map, region, this.assets);
    this.arenaScene.add(...arenaParts(this.arena));
    this.objects.useSceneDump(this.assets.scenes.get(region));
    return this.arena;
  }

  private renderArenaObjectsDepth(): void {
    if (this.arena === null) {
      return;
    }
    const { floors, translucent, chunkLines } = this.arena;
    const skipped = [floors, translucent, chunkLines];
    const shown = skipped.map((part) => part.visible);
    skipped.forEach((part) => (part.visible = false));
    this.arenaScene.overrideMaterial = DEPTH_ONLY;
    this.renderer.render(this.arenaScene, this.camera);
    this.arenaScene.overrideMaterial = null;
    skipped.forEach((part, i) => (part.visible = shown[i]!));
  }

  private resize(): { width: number; height: number } {
    const { clientWidth: width, clientHeight: height } = this.canvas;
    const ratio = sharpPixelRatio(this.canvas);
    if (this.canvas.width !== Math.round(width * ratio) || this.canvas.height !== Math.round(height * ratio)) {
      this.renderer.setPixelRatio(ratio);
      this.renderer.setSize(width, height, false);
    }
    this.camera.aspect = width / Math.max(height, 1);
    return { width, height };
  }
}

function withLights(scene: Scene): Scene {
  const sun = new DirectionalLight(0xffffff, 1.6);
  sun.position.set(-20, 40, 15);
  scene.add(new HemisphereLight(0xffffff, 0x3a3226, 1.6), sun);
  return scene;
}
