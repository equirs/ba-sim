import {
  Color,
  DirectionalLight,
  Group,
  HemisphereLight,
  PerspectiveCamera,
  Plane,
  Raycaster,
  Scene,
  Vector2,
  Vector3,
  WebGLRenderer,
} from "three";
import type { TileMarkers } from "../../markers/tile-markers";
import type { CollisionMap } from "../../sim/map/collision-map";
import type { Tile } from "../../sim/tile";
import type { Point } from "../camera";
import { positionAlong } from "../interpolate";
import { PALETTE } from "../palette";
import type { DisplayOptions, Frame, GameView } from "../view";
import { buildArena } from "./arena";
import { buildChunkLines } from "./chunk-lines";
import { ArenaObjects, DISPENSER_OBJECT_ID, TRAP_OBJECT_IDS } from "./arena-objects";
import type { CacheModels } from "./cache-models";
import type { SceneDump } from "./client-dump";
import { buildClientScene } from "./client-scene";
import { tileOf, toWorld } from "./coordinates";
import { GroundItemsView } from "./ground-items";
import { LabelLayer } from "./labels";
import { FOCUS_HEIGHT, OrbitCamera } from "./orbit-camera";
import { TileOverlays } from "./tile-overlays";
import { Units } from "./units";

const MIDDLE_BUTTON = 1;

/** Assets from the game, on the dev server only: cache models and scenes dumped from the client, by region. */
export interface ClientAssets {
  readonly models: CacheModels;
  readonly scenes: ReadonlyMap<number, SceneDump>;
}

/** Draws the game in 3D with Three.js, from a camera orbiting the defender. */
export class SceneRenderer implements GameView {
  private readonly renderer: WebGLRenderer;
  private readonly scene = new Scene();
  private readonly camera = new PerspectiveCamera(45, 1, 0.1, 200);
  private readonly orbit: OrbitCamera;
  private readonly labels: LabelLayer;
  private readonly units: Units;
  private readonly items: GroundItemsView;
  private readonly objects: ArenaObjects;
  private readonly overlays = new TileOverlays();
  private arena: { readonly region: number; readonly group: Group } | null = null;
  private lastFrameTime: number | null = null;

  constructor(
    readonly canvas: HTMLCanvasElement,
    private readonly markers: TileMarkers,
    private readonly options: DisplayOptions,
    private readonly assets: ClientAssets,
  ) {
    const { models } = assets;
    this.orbit = new OrbitCamera(options);
    this.units = new Units(models);
    this.items = new GroundItemsView(models);
    this.objects = new ArenaObjects(models);
    this.renderer = new WebGLRenderer({ canvas, antialias: true });
    this.labels = new LabelLayer(canvas.parentElement ?? document.body);
    this.scene.background = new Color(PALETTE.void);
    const sun = new DirectionalLight(0xffffff, 1.6);
    sun.position.set(-20, 40, 15);
    this.scene.add(new HemisphereLight(0xffffff, 0x3a3226, 1.6), sun);
    this.scene.add(this.units.group, this.items.group, this.objects.group, this.overlays.group);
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
    this.showArena(game.map, game.region);
    const player = game.defender;
    const drawnAt = toWorld(positionAlong(player.previousPosition, player.stepsThisTick, progress), FOCUS_HEIGHT);
    const focus = this.orbit.follow(drawnAt, seconds);
    this.camera.position.copy(this.orbit.positionFor(focus));
    this.camera.lookAt(focus);
    this.camera.fov = this.orbit.fieldOfView(size.height);
    this.camera.updateProjectionMatrix();
    const labels = [
      ...this.overlays.update(frame, this.markers.inRegion(game.region), this.options),
      ...this.items.update(game.ground.all(), this.options.showFoodQuality),
      ...this.objects.update(game),
      ...this.units.update(game, progress, this.options.showRunnerState),
    ];
    this.renderer.render(this.scene, this.camera);
    this.labels.show(labels, this.camera, size);
  }

  /** Returns the tile where a ray from the camera through the point meets the ground. */
  tileAt(point: Point): Tile | null {
    const { clientWidth: width, clientHeight: height } = this.canvas;
    const pointer = new Vector2((point.x / width) * 2 - 1, 1 - (point.y / height) * 2);
    const raycaster = new Raycaster();
    raycaster.setFromCamera(pointer, this.camera);
    const ground = raycaster.ray.intersectPlane(new Plane(new Vector3(0, 1, 0), 0), new Vector3());
    return ground === null ? null : tileOf(ground);
  }

  zoom(factor: number): void {
    this.orbit.zoom(factor);
  }

  setShown(shown: boolean): void {
    this.lastFrameTime = null;
    this.canvas.hidden = !shown;
    this.labels.root.hidden = !shown;
  }

  // the client's own scene for the region when there is a dump of it, or a stand-in built from the collision map
  private showArena(map: CollisionMap, region: number): void {
    if (this.arena?.region === region) {
      return;
    }
    if (this.arena !== null) {
      this.scene.remove(this.arena.group);
    }
    const dump = this.assets.scenes.get(region);
    const client = dump === undefined ? null : buildClientScene(dump, TRAP_OBJECT_IDS);
    this.objects.showDispenser(client === null || !client.objectIds.has(DISPENSER_OBJECT_ID));
    const group = new Group();
    group.add(client?.mesh ?? buildArena(map), buildChunkLines(map));
    this.arena = { region, group };
    this.scene.add(group);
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
