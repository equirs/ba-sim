import {
  BufferGeometry,
  Float32BufferAttribute,
  Group,
  Line,
  LineBasicMaterial,
  type Mesh,
  type MeshLambertMaterial,
} from "three";
import type { Game } from "../../sim/game";
import type { Healer } from "../../sim/healers/healer";
import { runnerPath } from "../../sim/runners/runner-movement";
import { sameTile } from "../../sim/tile";
import { healerStackOrder } from "../click-targets";
import { positionAlong } from "../interpolate";
import { PALETTE } from "../palette";
import { placeRunners, type RunnerPlacement } from "../runner-placement";
import { runnerStateRuns } from "../runner-state";
import { animatedMesh, type CacheAnimations, type CacheModels } from "./cache-models";
import type { Clickable } from "./clickbox";
import { Facings } from "./coordinates";
import type { Label } from "./labels";
import type { Animator } from "./model-animations";
import { Pool } from "./pool";
import { capsule } from "./stand-ins";
import type { Terrain } from "./terrain";
import { UnitPoses } from "./unit-poses";

const RUNNER_HEIGHT = 0.9;
const HEALER_HEIGHT = 1.3;
// ticks a healer's spray and last hit stay up
const HEALER_EFFECT_TICKS = 2;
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
 * Draws runners and healers from their cache models, animated when the export has their animations, or as capsules
 * without them. Runners carry overhead text, and their numbers or, when asked, their cycle state. Healers carry their
 * numbers and hitpoints.
 */
export class Units {
  readonly group = new Group();
  private readonly runners: Pool<Mesh>;
  private readonly healers: Pool<Mesh>;
  // the healers drawn this frame, in the order a stack's menu lists them
  private healerClickables: Clickable[] = [];
  private readonly animators = new WeakMap<Mesh, Animator>();
  private readonly poses = new UnitPoses();
  private readonly paths = new Pool(this.group, pathLine);
  // tints that multiply a cache model's own colors, or a stand-in's colors
  private readonly runnerColors: { readonly alive: string; readonly dying: string };
  private readonly facings = new Facings();

  constructor(models: CacheModels, animations: CacheAnimations) {
    const { runner, healer } = models;
    this.healers = new Pool(this.group, () => {
      if (healer === undefined) {
        return capsule(0.3, HEALER_HEIGHT, PALETTE.healer);
      }
      const { mesh, animator } = animatedMesh(healer, animations.healer);
      if (animator !== null) {
        this.animators.set(mesh, animator);
      }
      return mesh;
    });
    this.runners = new Pool(this.group, () => {
      if (runner === undefined) {
        return capsule(0.25, RUNNER_HEIGHT, PALETTE.runner);
      }
      const { mesh, animator } = animatedMesh(runner, animations.runner);
      if (animator !== null) {
        this.animators.set(mesh, animator);
      }
      return mesh;
    });
    this.runnerColors =
      runner === undefined
        ? { alive: PALETTE.runner, dying: PALETTE.runnerDying }
        : { alive: "#ffffff", dying: "#666666" };
  }

  /** Returns the healers that clicks can act on. */
  get clickables(): readonly Clickable[] {
    return this.healerClickables;
  }

  /** Moves the units to where they are partway through the tick, and returns the labels to show. */
  update(game: Game, terrain: Terrain, progress: number, showState: boolean): Label[] {
    const labels = placeRunners(game.runners.list, progress).flatMap((placement) =>
      this.placeRunner({ game, terrain, progress, showState }, placement),
    );
    this.runners.finish();
    this.paths.finish();
    const meshes = new Map(
      game.healers.list.map((healer) => [healer, this.placeHealer(game, terrain, progress, healer)]),
    );
    this.healers.finish();
    this.healerClickables = healerStackOrder(game).map((healer) => ({
      mesh: meshes.get(healer)!.body,
      target: { kind: "healer", id: healer.id },
    }));
    return [...labels, ...[...meshes.values()].map(({ label }) => label)];
  }

  private placeHealer(
    game: Game,
    terrain: Terrain,
    progress: number,
    healer: Healer,
  ): { readonly body: Mesh; readonly label: Label } {
    const body = this.healers.take();
    const moved = !sameTile(healer.position, healer.previousPosition);
    const center = positionAlong(healer.previousPosition, moved ? [healer.position] : [], progress);
    body.position.copy(terrain.at(center));
    body.rotation.y = this.facings.along(healer, healer.previousPosition, healer.position);
    body.renderOrder = game.healerView.order.indexOf(healer);
    this.animators.get(body)?.show(this.poses.healer(game, healer, progress));
    const words = [`${healer.id}: ${healer.hitpoints}/${healer.maxHitpoints}`];
    if (healer.lastHit !== null && game.ticks - healer.lastHit.tick < HEALER_EFFECT_TICKS) {
      words.push(`-${healer.lastHit.amount}`);
    }
    if (healer.sprayedOn !== null && game.ticks - healer.sprayedOn < HEALER_EFFECT_TICKS) {
      words.push("spray");
    }
    return {
      body,
      label: { text: words.join(" "), at: terrain.at(center, HEALER_HEIGHT + 0.2), color: PALETTE.runnerState },
    };
  }

  // stacked runners overlap as in the client, which draws them in its view order, so the last one shows on top
  private placeRunner(
    { game, terrain, progress, showState }: UnitFrame,
    { runner, center, slot }: RunnerPlacement,
  ): Label[] {
    const body = this.runners.take();
    body.position.copy(terrain.at(center));
    body.rotation.y = this.facings.along(runner, runner.previousPosition, runner.position);
    body.renderOrder = game.defenderView.order.indexOf(runner);
    this.animators.get(body)?.show(this.poses.runner(game, runner, progress));
    (body.material as MeshLambertMaterial).color.set(runner.dying ? this.runnerColors.dying : this.runnerColors.alive);
    const line = (n: number) => terrain.at(center, RUNNER_HEIGHT + 0.35 + (slot.index + n) * LINE_SPACING);
    const labels: Label[] = [];
    // the cycle state starts with the runner's number, so the number alone shows only without it
    if (!showState) {
      labels.push({
        text: String(runner.id),
        at: terrain.at(center, RUNNER_HEIGHT * 0.6 + slot.index * LINE_SPACING),
        color: PALETTE.runnerState,
      });
    }
    if (runner.speech !== null && game.ticks - runner.speech.tick < SPEECH_TICKS) {
      labels.push({ text: runner.speech.text, at: line(0), color: PALETTE.speech });
    }
    if (showState) {
      this.drawPath(game, terrain, center, runner);
      labels.push({ runs: runnerStateRuns(game, runner), at: line(1) });
    }
    return labels;
  }

  // the runner's path to its destination, green when it is heading for food
  private drawPath(
    game: Game,
    terrain: Terrain,
    at: { x: number; y: number },
    runner: RunnerPlacement["runner"],
  ): void {
    const line = this.paths.take();
    const points = [
      terrain.at(at, 0.05),
      ...runnerPath(game, runner).map((step) => terrain.tileCenter(step, 0.05)),
    ].slice(0, PATH_POINTS);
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
