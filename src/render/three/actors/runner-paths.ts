import { BufferGeometry, Float32BufferAttribute, Group, Line, LineBasicMaterial } from "three";
import type { Game } from "../../../sim/game";
import type { Runner } from "../../../sim/penance/runners/runner";
import type { Point } from "../../camera";
import { runnerPathLine } from "../../motion/runner-placement";
import { PALETTE } from "../../palette";
import type { Terrain } from "../arena/terrain";
import { Pool } from "../pool";

// points a path line can hold, more than any path across the arena
const PATH_POINTS = 80;

/** Draws runners' paths to their destinations, blue when one is heading for food. */
export class RunnerPaths {
  readonly group = new Group();
  private readonly lines = new Pool(this.group, pathLine);

  /** Draws the path of a runner drawn at the point. */
  draw(game: Game, terrain: Terrain, at: Point, runner: Runner): void {
    const line = this.lines.take();
    const points = runnerPathLine(game, runner, at)
      .slice(0, PATH_POINTS)
      .map((point) => terrain.at(point, 0.05));
    const position = line.geometry.getAttribute("position");
    points.forEach((point, i) => position.setXYZ(i, point.x, point.y, point.z));
    position.needsUpdate = true;
    line.geometry.setDrawRange(0, points.length);
    line.material.color.set(runner.target === null ? PALETTE.runnerFreePath : PALETTE.runnerTarget);
  }

  /** Hides the lines this frame didn't draw. */
  finish(): void {
    this.lines.finish();
  }
}

// a line with room for a whole path, drawn up to the points in use; its bounds change, so it is never culled
function pathLine(): Line<BufferGeometry, LineBasicMaterial> {
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute(new Float32Array(PATH_POINTS * 3), 3));
  const line = new Line(geometry, new LineBasicMaterial());
  line.frustumCulled = false;
  return line;
}
