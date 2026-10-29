import {
  BufferGeometry,
  CapsuleGeometry,
  Float32BufferAttribute,
  Group,
  Line,
  LineBasicMaterial,
  Mesh,
  MeshLambertMaterial,
} from "three";
import type { Game } from "../../sim/game";
import { runnerPath } from "../../sim/runners/runner-movement";
import { sameTile, type Tile } from "../../sim/tile";
import { positionAlong } from "../interpolate";
import { PALETTE } from "../palette";
import { placeRunners, type RunnerPlacement } from "../runner-placement";
import { modelMesh, type CacheAnimations, type CacheModels } from "./cache-models";
import { facing } from "./coordinates";
import type { Label } from "./labels";
import { Animator } from "./model-animations";
import { Pool } from "./pool";
import type { Terrain } from "./terrain";
import { UnitPoses } from "./unit-poses";

const PLAYER_HEIGHT = 1.6;
const RUNNER_HEIGHT = 0.9;
// ticks a runner's overhead text stays up
const SPEECH_TICKS = 2;
// world units between the overhead text lines of stacked runners
const LINE_SPACING = 0.35;
// points a runner's path line can hold, more than any path across the arena
const PATH_POINTS = 80;

// what a frame draws units for
interface UnitFrame {
  readonly game: Game;
  readonly terrain: Terrain;
  readonly progress: number;
  readonly showState: boolean;
}

/**
 * Draws the player and runners from cache models, animated when the export has their animations, or as capsules
 * without them. Runners carry their numbers, overhead text and, when asked, cycle state.
 */
export class Units {
  readonly group = new Group();
  private readonly player: Mesh;
  private readonly hammer: Mesh | null;
  private readonly runners: Pool<Mesh>;
  private readonly animators = new WeakMap<Mesh, Animator>();
  private readonly poses = new UnitPoses();
  private readonly paths = new Pool(this.group, pathLine);
  // tints that multiply a cache model's own colors, or a stand-in's colors
  private readonly runnerColors: { readonly alive: string; readonly dying: string };
  // the way each player and runner last stepped, which they keep facing while standing still
  private readonly facings = new WeakMap<object, number>();

  constructor(models: CacheModels, private readonly animations: CacheAnimations) {
    const { player, runner, imcandoHammer } = models;
    this.player = player === undefined ? capsule(0.3, PLAYER_HEIGHT, PALETTE.player) : this.animated(player, "player");
    this.hammer = imcandoHammer === undefined ? null : this.animated(imcandoHammer, "imcandoHammer");
    if (this.hammer !== null) {
      this.player.add(this.hammer);
    }
    this.group.add(this.player);
    this.runners = new Pool(this.group, () =>
      runner === undefined ? capsule(0.25, RUNNER_HEIGHT, PALETTE.runner) : this.animated(runner, "runner"),
    );
    this.runnerColors = runner === undefined ? { alive: PALETTE.runner, dying: PALETTE.runnerDying } : { alive: "#ffffff", dying: "#666666" };
  }

  /** Moves everything to where it is partway through the tick, and returns the labels to show. */
  update(game: Game, terrain: Terrain, progress: number, showState: boolean): Label[] {
    const player = game.defender;
    const steps = player.stepsThisTick;
    this.player.position.copy(terrain.at(positionAlong(player.previousPosition, steps, progress)));
    const { facing: faced } = player;
    this.player.rotation.y =
      faced === null
        ? this.faceAlong(player, steps.at(-2) ?? player.previousPosition, steps.at(-1) ?? player.previousPosition)
        : facing(faced.x - player.position.x, faced.y - player.position.y);
    if (this.hammer !== null) {
      this.hammer.visible = game.options.hammerEquipped;
    }
    const clips = this.animations.player?.clips;
    if (clips !== undefined) {
      const pose = this.poses.player(game, player, progress, clips);
      [this.player, this.hammer].forEach((mesh) => mesh !== null && this.animators.get(mesh)?.show(pose));
    }
    const labels = placeRunners(game.runners.list, progress).flatMap((placement) =>
      this.placeRunner({ game, terrain, progress, showState }, placement),
    );
    this.runners.finish();
    this.paths.finish();
    return labels;
  }

  // stacked runners overlap as in the client, which draws them in its view order, so the last one shows on top
  private placeRunner({ game, terrain, progress, showState }: UnitFrame, { runner, center, slot }: RunnerPlacement): Label[] {
    const body = this.runners.take();
    body.position.copy(terrain.at(center));
    body.rotation.y = this.faceAlong(runner, runner.previousPosition, runner.position);
    body.renderOrder = game.defenderView.order.indexOf(runner);
    this.animators.get(body)?.show(this.poses.runner(game, runner, progress));
    (body.material as MeshLambertMaterial).color.set(runner.dying ? this.runnerColors.dying : this.runnerColors.alive);
    const line = (n: number) => terrain.at(center, RUNNER_HEIGHT + 0.35 + (slot.index + n) * LINE_SPACING);
    const labels: Label[] = [
      { text: String(runner.id), at: terrain.at(center, RUNNER_HEIGHT * 0.6 + slot.index * LINE_SPACING), color: PALETTE.runnerState },
    ];
    if (runner.speech !== null && game.ticks - runner.speech.tick < SPEECH_TICKS) {
      labels.push({ text: runner.speech.text, at: line(0), color: PALETTE.speech });
    }
    if (showState) {
      this.drawPath(game, terrain, center, runner);
      labels.push({ text: `#${runner.id} c${runner.cycleTick} m${runner.movementCount}`, at: line(1), color: PALETTE.runnerState });
    }
    return labels;
  }

  // a cache model's mesh, with a geometry of its own to pose when the model has animations
  private animated(geometry: BufferGeometry, name: keyof CacheAnimations): Mesh {
    const animations = this.animations[name];
    if (animations === undefined) {
      return modelMesh(geometry);
    }
    const mesh = modelMesh(geometry.clone());
    this.animators.set(mesh, new Animator(mesh, animations));
    return mesh;
  }

  private faceAlong(unit: object, from: Tile, to: Tile): number {
    if (!sameTile(from, to)) {
      this.facings.set(unit, facing(to.x - from.x, to.y - from.y));
    }
    return this.facings.get(unit) ?? 0;
  }

  // the runner's path to its destination, green when it is heading for food
  private drawPath(game: Game, terrain: Terrain, at: { x: number; y: number }, runner: RunnerPlacement["runner"]): void {
    const line = this.paths.take();
    const points = [terrain.at(at, 0.05), ...runnerPath(game, runner).map((step) => terrain.tileCenter(step, 0.05))].slice(0, PATH_POINTS);
    const position = line.geometry.getAttribute("position");
    points.forEach((point, i) => position.setXYZ(i, point.x, point.y, point.z));
    position.needsUpdate = true;
    line.geometry.setDrawRange(0, points.length);
    (line.material as LineBasicMaterial).color.set(runner.target === null ? PALETTE.runner : PALETTE.runnerTarget);
  }
}

// a line with room for a whole path, drawn up to the points in use; its bounds change, so it is never culled
function pathLine(): Line {
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute(new Float32Array(PATH_POINTS * 3), 3));
  const line = new Line(geometry, new LineBasicMaterial());
  line.frustumCulled = false;
  return line;
}

// a capsule standing on the ground at its position
function capsule(radius: number, height: number, color: string): Mesh {
  const geometry = new CapsuleGeometry(radius, height - 2 * radius);
  geometry.translate(0, height / 2, 0);
  return new Mesh(geometry, new MeshLambertMaterial({ color }));
}
