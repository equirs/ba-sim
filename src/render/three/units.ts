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
import { runnerPath } from "../../sim/runners/runner-movement";
import { PALETTE } from "../palette";
import { placeRunners, type RunnerPlacement } from "../runner-placement";
import { runnerStateRuns } from "../runner-state";
import { animatedMesh, type CacheAnimations, type CacheModels } from "./cache-models";
import { Facings } from "./coordinates";
import type { Label } from "./labels";
import type { Animator } from "./model-animations";
import { Pool } from "./pool";
import { capsule } from "./stand-ins";
import type { Terrain } from "./terrain";
import { UnitPoses } from "./unit-poses";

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
 * Draws the runners from their cache model, animated when the export has its animations, or as capsules without it.
 * Runners carry overhead text, and their numbers or, when asked, their cycle state.
 */
export class Units {
  readonly group = new Group();
  private readonly runners: Pool<Mesh>;
  private readonly animators = new WeakMap<Mesh, Animator>();
  private readonly poses = new UnitPoses();
  private readonly paths = new Pool(this.group, pathLine);
  // tints that multiply a cache model's own colors, or a stand-in's colors
  private readonly runnerColors: { readonly alive: string; readonly dying: string };
  private readonly facings = new Facings();

  constructor(models: CacheModels, animations: CacheAnimations) {
    const { runner } = models;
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

  /** Moves the runners to where they are partway through the tick, and returns the labels to show. */
  update(game: Game, terrain: Terrain, progress: number, showState: boolean): Label[] {
    const labels = placeRunners(game.runners.list, progress).flatMap((placement) =>
      this.placeRunner({ game, terrain, progress, showState }, placement),
    );
    this.runners.finish();
    this.paths.finish();
    return labels;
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
