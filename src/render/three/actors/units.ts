import {
  BufferGeometry,
  Float32BufferAttribute,
  Group,
  Line,
  LineBasicMaterial,
  type Mesh,
  type MeshLambertMaterial,
} from "three";
import { healerLabel, poisonRuns, spaced, type HealerInfoOptions } from "../../healer-info";
import type { Game } from "../../../sim/game";
import type { Player } from "../../../sim/player/player";
import type { Runner } from "../../../sim/penance/runners/runner";
import type { ActorStacks } from "../../actor-stacks";
import type { Point } from "../../camera";
import { Healer } from "../../../sim/penance/healers/healer";
import { actorAlong, actorSteps } from "../../motion/interpolate";
import { PALETTE } from "../../palette";
import { placeRunners, runnerPathLine, type RunnerPlacement } from "../../motion/runner-placement";
import { runnerStateRuns } from "../../motion/runner-state";
import { modelHeight } from "./actor-anchor";
import { ActorTurning, stepAt, type TurnGoal } from "./actor-turning";
import { animatedMesh, type CacheAnimations, type CacheModels } from "../models/cache-models";
import { showWave } from "../models/penance-shades";
import type { Clickable } from "../clickbox";
import type { DisplayOptions, OverheadNpc } from "../../view";
import type { Label } from "../labels";
import type { Animator } from "../models/model-animations";
import { CombatNpcMeshes } from "./combat-npc-meshes";
import { setOpacity } from "../effects/fade";
import { Pool } from "../pool";
import { capsule } from "./stand-ins";
import { EggHits } from "../effects/egg-hits";
import { EggMeshes } from "../effects/egg-meshes";
import { SprayPuffs } from "../effects/spray-puffs";
import { ProjectileMeshes } from "../effects/projectile-meshes";
import type { Terrain } from "../arena/terrain";
import { UnitPoses } from "./unit-poses";

const RUNNER_HEIGHT = 0.9;
const HEALER_HEIGHT = 1.3;
// the client's height in tiles for an NPC it has never drawn, which holds a hidden spawn's health bar low (200 fine units)
const UNDRAWN_HEIGHT = 200 / 128;
// keeps a healer's label off the client's hitsplats, which sit halfway up its model
const LABEL_BELOW_OVERHEADS = 0.2;
// ticks a healer's last hit stays up
const HEALER_EFFECT_TICKS = 2;
// ticks a runner's overhead text stays up
const SPEECH_TICKS = 2;
// world units between the overhead text lines of stacked runners
const LINE_SPACING = 0.35;
// points a runner's path line can hold, more than any path across the arena
const PATH_POINTS = 80;

// the display options units follow
type UnitOptions = HealerInfoOptions & Pick<DisplayOptions, "showRunnerState" | "hideDeadNpcs">;

// what a frame draws units for
interface UnitFrame {
  readonly game: Game;
  readonly terrain: Terrain;
  readonly progress: number;
  readonly options: UnitOptions;
  readonly clientOverheads: boolean;
  /** The player whose client draws this view. */
  readonly player: Player;
  /** Who the viewer's client draws, which decides who a stack hides. */
  readonly stacks: ActorStacks;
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
  // the NPCs this frame, last drawn first, as clicks on overlapping models list them
  private npcClickables: Clickable[] = [];
  private bodies = new Map<OverheadNpc, Mesh>();
  // the height the client last measured each npc's model at, which only happens while it draws the model
  private readonly heights = new WeakMap<OverheadNpc, number>();
  private readonly animators = new WeakMap<Mesh, Animator>();
  private readonly poses = new UnitPoses();
  private readonly paths = new Pool(this.group, pathLine);
  // tints that multiply a cache model's own colors, or a stand-in's colors
  // the stand-in's colors, as a cache model's death animation shows the death
  private readonly runnerColors: { readonly alive: string; readonly dying: string } | null;
  private readonly turning = new ActorTurning();
  private readonly puffs: SprayPuffs;
  private readonly eggs: EggMeshes;
  private readonly projectiles: ProjectileMeshes;
  private readonly eggHits: EggHits;
  private readonly combat: CombatNpcMeshes;

  constructor(models: CacheModels, animations: CacheAnimations) {
    const { runner, healer } = models;
    this.puffs = new SprayPuffs(models, animations);
    this.combat = new CombatNpcMeshes(models, animations);
    this.eggs = new EggMeshes(models, animations);
    this.projectiles = new ProjectileMeshes(models, animations);
    this.eggHits = new EggHits(models, animations);
    this.group.add(this.puffs.group, this.eggs.group, this.projectiles.group, this.eggHits.group, this.combat.group);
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
    this.runnerColors = runner === undefined ? { alive: PALETTE.runner, dying: PALETTE.runnerDying } : null;
  }

  /** Returns the healers and runners, whose hidden models take no clicks but can still be outlined. */
  get clickables(): readonly Clickable[] {
    return [...this.npcClickables, ...this.combat.clickables];
  }

  /** Returns an npc's height for its overhead graphics, frozen while a stack hides it. */
  height(npc: OverheadNpc): number {
    return this.heights.get(npc) ?? UNDRAWN_HEIGHT;
  }

  /** Returns the model drawn for an npc this frame, if it has one. */
  body(npc: OverheadNpc): Mesh | undefined {
    return this.bodies.get(npc);
  }

  /** Moves the units to where they are partway through the tick, and returns the labels to show. */
  update(frame: UnitFrame): Label[] {
    const { game, player, stacks } = frame;
    const order = game.npcOrder(player);
    const hidden = (npc: Runner | Healer) => order.includes(npc) && !stacks.drawn.has(npc);
    const bodies = new Map<Runner | Healer, Mesh>();
    const labels = placeRunners(game.runners.list, frame.progress).flatMap((placement) => {
      const placed = this.placeRunner(frame, placement);
      placed.body.visible = !hidden(placement.runner);
      bodies.set(placement.runner, placed.body);
      return placed.labels;
    });
    this.runners.finish();
    this.paths.finish();
    const healers = game.healers.list.map((healer) => ({ healer, ...this.placeHealer(frame, healer) }));
    this.healers.finish();
    healers.forEach(({ healer, body }) => {
      body.visible = !hidden(healer);
      bodies.set(healer, body);
    });
    this.puffs.update(
      game,
      frame.progress,
      new Map(healers.filter(({ body }) => body.visible).map(({ healer, body }) => [healer, body])),
    );
    this.eggs.update(game, frame.progress, frame.terrain);
    this.projectiles.update(game, frame.progress, frame.terrain);
    this.combat.update(game, frame.progress, frame.terrain, {
      stacks,
      hideDeadNpcs: frame.options.hideDeadNpcs,
    });
    this.bodies = new Map<OverheadNpc, Mesh>([...bodies, ...this.combat.bodies]);
    this.bodies.forEach((body, npc) => {
      if (body.visible) {
        this.heights.set(npc, modelHeight(body));
      }
    });
    this.eggHits.update(game, frame.progress, this.bodies);
    this.npcClickables = [...order].reverse().map((npc) => ({
      mesh: bodies.get(npc)!,
      target: { kind: npc instanceof Healer ? "healer" : "runner", id: npc.id },
      lines: stacks.lines(npc),
    }));
    // a hidden healer's number would sit on top of the one over it
    const shown = healers.filter(({ body }) => body.visible || !frame.clientOverheads);
    return [...labels, ...shown.flatMap((healer) => healer.labels)];
  }

  private placeHealer(frame: UnitFrame, healer: Healer): { readonly body: Mesh; readonly labels: Label[] } {
    const { game, player, terrain, progress } = frame;
    const body = this.healers.take();
    const center = actorAlong(healer, progress);
    body.position.copy(terrain.at(center));
    const step = stepAt(healer.previousPosition, actorSteps(healer), progress);
    const goal: TurnGoal = { at: center, step, faceActor: healerTargetAt(healer, progress) };
    const turn = this.turning.update(healer, goal, game.ticks + progress);
    body.rotation.y = turn.radians;
    body.renderOrder = game.npcOrder(player).indexOf(healer);
    this.animators.get(body)?.show(this.poses.healer(game.ticks + progress, healer, turn));
    showWave(body, game.options.wave);
    const opacity = frame.stacks.opacity(healer);
    setOpacity(body, opacity);
    return { body, labels: healerLabels(frame, healer, center).map((label) => ({ ...label, opacity })) };
  }

  // runners moving in a stack overlap as in the client, which draws them in its list's order, so the last shows on top
  private placeRunner(
    { game, player, terrain, progress, options, stacks }: UnitFrame,
    { runner, center, slot }: RunnerPlacement,
  ): { readonly body: Mesh; readonly labels: Label[] } {
    const body = this.runners.take();
    body.position.copy(terrain.at(center));
    const step = stepAt(runner.previousPosition, actorSteps(runner), progress);
    const turn = this.turning.update(runner, { at: center, step }, game.ticks + progress);
    body.rotation.y = turn.radians;
    body.renderOrder = game.npcOrder(player).indexOf(runner);
    this.animators.get(body)?.show(this.poses.runner(game.ticks + progress, runner, turn));
    showWave(body, game.options.wave);
    if (this.runnerColors !== null) {
      (body.material as MeshLambertMaterial).color.set(
        runner.dying ? this.runnerColors.dying : this.runnerColors.alive,
      );
    }
    const opacity = stacks.opacity(runner);
    setOpacity(body, opacity);
    const line = (n: number) => terrain.at(center, RUNNER_HEIGHT + 0.35 + (slot.index + n) * LINE_SPACING);
    const labels: Label[] = [];
    if (runner.speech !== null && game.ticks - runner.speech.tick < SPEECH_TICKS) {
      labels.push({ text: runner.speech.text, at: line(0), color: PALETTE.speech });
    }
    if (options.showRunnerState && opacity > 0) {
      this.drawPath(game, terrain, center, runner);
      labels.push({ runs: runnerStateRuns(game, runner), at: line(1) });
    }
    return { body, labels: labels.map((label) => ({ ...label, opacity })) };
  }

  // the runner's path to its destination, blue when it is heading for food
  private drawPath(
    game: Game,
    terrain: Terrain,
    at: { x: number; y: number },
    runner: RunnerPlacement["runner"],
  ): void {
    const line = this.paths.take();
    const points = runnerPathLine(game, runner, at)
      .slice(0, PATH_POINTS)
      .map((point) => terrain.at(point, 0.05));
    const position = line.geometry.getAttribute("position");
    points.forEach((point, i) => position.setXYZ(i, point.x, point.y, point.z));
    position.needsUpdate = true;
    line.geometry.setDrawRange(0, points.length);
    (line.material as LineBasicMaterial).color.set(runner.target === null ? PALETTE.runner : PALETTE.runnerTarget);
  }
}

// where a healer's target is drawn, which the healer keeps facing
// the client's interface draws hitpoints, hits and poison info when it's loaded, so only the number shows here
function healerLabels(
  { game, terrain, clientOverheads, options: healerInfo }: UnitFrame,
  healer: Healer,
  center: Point,
): Label[] {
  const label = healerLabel(healer, healerInfo.healerLabel);
  if (clientOverheads) {
    const at = terrain.at(center, LABEL_BELOW_OVERHEADS);
    return label === null ? [] : [{ text: label, at, color: PALETTE.runnerState }];
  }
  const hitpoints = `${healer.hitpoints}/${healer.maxHitpoints}`;
  const words = [label === null ? hitpoints : `${label}: ${hitpoints}`];
  if (healer.lastHit !== null && game.ticks - healer.lastHit.tick < HEALER_EFFECT_TICKS) {
    words.push(`-${healer.lastHit.amount}`);
  }
  const labels: Label[] = [
    { text: words.join(" "), at: terrain.at(center, HEALER_HEIGHT + 0.2), color: PALETTE.runnerState },
  ];
  const poison = poisonRuns(healer, game.ticks, healerInfo);
  if (poison.length > 0) {
    labels.push({ runs: spaced(poison), at: terrain.at(center, HEALER_HEIGHT + 0.2 + LINE_SPACING) });
  }
  return labels;
}

function healerTargetAt({ target }: Healer, progress: number): Point | null {
  if (target === null) {
    return null;
  }
  return actorAlong(target.kind === "player" ? target.player : target.runner, progress);
}

// a line with room for a whole path, drawn up to the points in use; its bounds change, so it is never culled
function pathLine(): Line {
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute(new Float32Array(PATH_POINTS * 3), 3));
  const line = new Line(geometry, new LineBasicMaterial());
  line.frustumCulled = false;
  return line;
}
