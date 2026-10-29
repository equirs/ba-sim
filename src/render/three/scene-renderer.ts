import {
  Box3,
  DirectionalLight,
  Group,
  HemisphereLight,
  type Object3D,
  PerspectiveCamera,
  Raycaster,
  Scene,
  Vector2,
  Vector3,
  WebGLRenderer,
} from "three";
import type { TileMarkers } from "../../markers/tile-markers";
import type { Command, Target } from "../../sim/commands";
import type { Game } from "../../sim/game";
import { targetTile } from "../../sim/interactions";
import type { CollisionMap } from "../../sim/map/collision-map";
import type { Tile } from "../../sim/tile";
import type { Point } from "../camera";
import { positionAlong } from "../interpolate";
import { PALETTE } from "../palette";
import type { ClickTarget, DisplayOptions, Frame, GameView } from "../view";
import { buildArena } from "./arena";
import { buildChunkLines } from "./chunk-lines";
import { ArenaObjects, OWN_OBJECT_IDS } from "./arena-objects";
import type { CacheAnimations, CacheModels } from "./cache-models";
import type { SceneDump } from "./client-dump";
import { buildClientScene } from "./client-scene";
import { clickTargetOf } from "../click-targets";
import { type Clickable, inClickbox, toCanvas } from "./clickbox";
import { tileOf } from "./coordinates";
import { GroundItemsView } from "./ground-items";
import { LabelLayer } from "./labels";
import { FOCUS_HEIGHT, OrbitCamera } from "./orbit-camera";
import { Terrain } from "./terrain";
import { TileOverlays } from "./tile-overlays";
import { Players } from "./players";
import { Units } from "./units";

const MIDDLE_BUTTON = 1;

/**
 * Assets from the game, on the dev server only: cache models and their animations, and by region terrain and scenes
 * dumped from the client.
 */
export interface ClientAssets {
  readonly models: CacheModels;
  readonly animations: CacheAnimations;
  readonly terrains: ReadonlyMap<number, Terrain>;
  readonly scenes: ReadonlyMap<number, SceneDump>;
}

interface ShownArena {
  readonly region: number;
  readonly terrain: Terrain;
  readonly ground: Group;
  readonly objects: Object3D;
}

/**
 * Draws the game in 3D with Three.js, from a camera orbiting the defender. Like the client, it draws the floor first
 * so its bumps never hide what stands on it, then RuneLite-style tile overlays over everything.
 */
export class SceneRenderer implements GameView {
  private readonly renderer: WebGLRenderer;
  private readonly ground = withLights(new Scene());
  private readonly scene = withLights(new Scene());
  private readonly overlayScene = new Scene();
  private readonly camera = new PerspectiveCamera(45, 1, 0.1, 200);
  private readonly orbit: OrbitCamera;
  private readonly labels: LabelLayer;
  private readonly units: Units;
  private readonly players: Players;
  private readonly items: GroundItemsView;
  private readonly objects: ArenaObjects;
  private readonly overlays = new TileOverlays();
  private arena: ShownArena | null = null;
  private lastFrameTime: number | null = null;

  constructor(
    readonly canvas: HTMLCanvasElement,
    private readonly markers: TileMarkers,
    private readonly options: DisplayOptions,
    private readonly assets: ClientAssets,
  ) {
    const { models, animations } = assets;
    this.orbit = new OrbitCamera(options);
    this.units = new Units(models, animations);
    this.players = new Players(models, animations);
    this.items = new GroundItemsView(models);
    this.objects = new ArenaObjects(models);
    this.renderer = new WebGLRenderer({ canvas, antialias: true });
    this.renderer.autoClear = false;
    this.renderer.localClippingEnabled = true;
    this.renderer.setClearColor(PALETTE.void);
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
    this.orbit.turnByKeys(frame.cameraTurn, seconds);
    const terrain = this.showArena(game.map, game.region);
    const player = game.defender;
    const drawnAt = terrain.at(positionAlong(player.previousPosition, player.stepsThisTick, progress), FOCUS_HEIGHT);
    const focus = this.orbit.follow(drawnAt, seconds);
    this.camera.position.copy(this.orbit.positionFor(focus));
    this.camera.lookAt(focus);
    this.camera.fov = this.orbit.fieldOfView(size.height);
    this.camera.updateProjectionMatrix();
    const labels = [
      ...this.overlays.update(frame, terrain, this.markers.inRegion(game.region), this.options),
      ...this.items.update(game.ground.all(), terrain, this.options.showFoodQuality),
      ...this.objects.update(game, terrain),
      ...this.units.update(game, terrain, progress, this.options.showRunnerState),
    ];
    this.players.update(game, terrain, progress);
    this.renderer.clear();
    this.renderer.render(this.ground, this.camera);
    this.renderer.clearDepth();
    this.renderer.render(this.scene, this.camera);
    this.renderer.render(this.overlayScene, this.camera);
    this.labels.show(labels, this.camera, size);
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
    const hits = [...this.objects.clickables, ...this.items.clickables]
      .filter(({ mesh }) => mesh.visible && inClickbox(mesh, this.camera, size, point))
      .map((hit, order) => ({ ...hit, order, distance: hit.mesh.position.distanceTo(this.camera.position) }))
      .sort((a, b) => a.distance - b.distance || a.order - b.order);
    return uniqueTargets(hits);
  }

  clickPoint(command: Command, game: Game): Point | null {
    if (command.type !== "walk" && command.type !== "interact") {
      return null;
    }
    const terrain = this.arena?.terrain ?? Terrain.FLAT;
    const world = command.type === "walk" ? terrain.tileCenter(command.target) : this.targetCenter(command.target, game, terrain);
    const size = { width: this.canvas.clientWidth, height: this.canvas.clientHeight };
    const point = toCanvas(world, this.camera, size);
    return point !== null && point.x >= 0 && point.y >= 0 && point.x < size.width && point.y < size.height ? point : null;
  }

  // the center of the target's model when one is drawn, or else of its tile
  private targetCenter(target: Target, game: Game, terrain: Terrain): Vector3 {
    const key = JSON.stringify(clickTargetOf(target));
    const drawn = [...this.objects.clickables, ...this.items.clickables].find((clickable) => JSON.stringify(clickable.target) === key);
    return drawn === undefined ? terrain.tileCenter(targetTile(game, target)) : new Box3().setFromObject(drawn.mesh, true).getCenter(new Vector3());
  }

  zoom(factor: number): void {
    this.orbit.zoom(factor);
  }

  cameraYaw(): number {
    return this.orbit.yaw;
  }

  setShown(shown: boolean): void {
    this.lastFrameTime = null;
    this.canvas.hidden = !shown;
    this.labels.root.hidden = !shown;
  }

  /**
   * Shows the client's own scene for the region when there is a dump of it, or a stand-in built from the collision
   * map, and returns the region's terrain. The stand-in is flat, so it ignores the terrain.
   */
  private showArena(map: CollisionMap, region: number): Terrain {
    if (this.arena?.region === region) {
      return this.arena.terrain;
    }
    if (this.arena !== null) {
      this.ground.remove(this.arena.ground);
      this.scene.remove(this.arena.objects);
    }
    const dump = this.assets.scenes.get(region);
    const terrain = dump === undefined ? Terrain.FLAT : (this.assets.terrains.get(region) ?? Terrain.FLAT);
    const client = dump === undefined ? null : buildClientScene(dump, terrain, OWN_OBJECT_IDS);
    const { ground: floor, objects } = client ?? buildArena(map);
    const ground = new Group();
    ground.add(floor, buildChunkLines(map, terrain));
    this.arena = { region, terrain, ground, objects };
    this.ground.add(ground);
    this.scene.add(objects);
    return terrain;
  }

  private resize(): { width: number; height: number } {
    const { clientWidth: width, clientHeight: height } = this.canvas;
    const ratio = window.devicePixelRatio || 1;
    if (this.canvas.width !== Math.round(width * ratio) || this.canvas.height !== Math.round(height * ratio)) {
      this.renderer.setPixelRatio(ratio);
      this.renderer.setSize(width, height, false);
    }
    this.camera.aspect = width / Math.max(height, 1);
    return { width, height };
  }
}

// a ground item pile once, though each of its kinds has a model
function uniqueTargets(hits: readonly Clickable[]): ClickTarget[] {
  const targets = new Map<string, ClickTarget>();
  for (const { target } of hits) {
    const key = JSON.stringify(target);
    if (!targets.has(key)) {
      targets.set(key, target);
    }
  }
  return [...targets.values()];
}

function withLights(scene: Scene): Scene {
  const sun = new DirectionalLight(0xffffff, 1.6);
  sun.position.set(-20, 40, 15);
  scene.add(new HemisphereLight(0xffffff, 0x3a3226, 1.6), sun);
  return scene;
}

/** Turns the camera while the middle mouse button is held, as in OSRS. */
function bindCameraDrag(canvas: HTMLCanvasElement, orbit: OrbitCamera): void {
  let last: { x: number; y: number } | null = null;
  canvas.addEventListener("pointerdown", (event) => {
    if (event.button === MIDDLE_BUTTON) {
      // stops the browser's autoscroll
      event.preventDefault();
      last = { x: event.clientX, y: event.clientY };
      canvas.setPointerCapture(event.pointerId);
    }
  });
  canvas.addEventListener("pointermove", (event) => {
    if (last !== null) {
      orbit.drag(event.clientX - last.x, event.clientY - last.y);
      last = { x: event.clientX, y: event.clientY };
    }
  });
  canvas.addEventListener("pointerup", (event) => {
    if (event.button === MIDDLE_BUTTON) {
      last = null;
    }
  });
}
