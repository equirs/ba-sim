import { Group, type Mesh } from "three";
import type { CombatKind, CombatNpc } from "../../../sim/penance/combat-npcs/combat-npc";
import type { Game } from "../../../sim/game";
import type { ActorStacks } from "../../actor-stacks";
import { npcLabel } from "../../npc-label";
import { PALETTE } from "../../palette";
import type { NpcLabel } from "../../view";
import type { Label } from "../labels";
import { actorAlong } from "../../motion/interpolate";
import { playerMotion } from "../../motion/player-motion";
import { ActorTurning, type TurnGoal } from "./actor-turning";
import { animatedMesh, type CacheAnimations, type CacheModels } from "../models/cache-models";
import { showWave } from "../models/penance-shades";
import type { Clickable } from "../clickbox";
import type { Animator } from "../models/model-animations";
import { setOpacity } from "../effects/fade";
import { Pool } from "../pool";
import { hidesDead } from "../../entity-hider";
import { capsule } from "./stand-ins";
import type { Terrain } from "../arena/terrain";

const TICK_SECONDS = 0.6;
const STAND_IN_RADIUS = 0.3;
const STAND_IN_HEIGHT = 1.6;
// keeps a label off the client's hitsplats, as for healers
const LABEL_HEIGHT = 0.2;

/** The viewer's stacks, whether Entity Hider hides dying npcs, and the debug label. */
interface CombatFrame {
  readonly stacks: ActorStacks;
  readonly hideDeadNpcs: boolean;
  readonly label: NpcLabel;
}

/** Draws the fighters and rangers, and offers them as click targets. */
export class CombatNpcMeshes {
  readonly group = new Group();
  clickables: readonly Clickable[] = [];
  bodies: ReadonlyMap<CombatNpc, Mesh> = new Map();
  private readonly animators = new Map<Mesh, Animator>();
  private readonly turning = new ActorTurning();
  private readonly pools: Record<CombatKind, Pool<Mesh>>;

  constructor(models: CacheModels, animations: CacheAnimations) {
    const pool = (kind: CombatKind, color: string) =>
      new Pool<Mesh>(this.group, () => {
        const model = models[kind];
        if (model === undefined) {
          return capsule(STAND_IN_RADIUS, STAND_IN_HEIGHT, color);
        }
        const { mesh, animator } = animatedMesh(model, animations[kind]);
        if (animator !== null) {
          this.animators.set(mesh, animator);
        }
        return mesh;
      });
    this.pools = { fighter: pool("fighter", PALETTE.fighter), ranger: pool("ranger", PALETTE.ranger) };
  }

  /**
   * Places the NPCs, hiding those under another actor's still stack, and dying ones when Entity Hider hides them.
   * Returns the shown ones' labels.
   */
  update(game: Game, progress: number, terrain: Terrain, { stacks, hideDeadNpcs, label }: CombatFrame): Label[] {
    const clickables: Clickable[] = [];
    const labels: Label[] = [];
    const bodies = new Map<CombatNpc, Mesh>();
    for (const group of Object.values(game.combat)) {
      for (const npc of group.list) {
        const body = this.place(game, npc, progress, terrain);
        setOpacity(body, stacks.opacity(npc));
        const hidden = hidesDead(npc, hideDeadNpcs);
        body.visible = stacks.drawn.has(npc) && !hidden;
        bodies.set(npc, body);
        const text = npcLabel(npc, label);
        if (body.visible && text !== null) {
          const at = terrain.underActor(actorAlong(npc, progress), LABEL_HEIGHT);
          labels.push({ text, at, color: PALETTE.runnerState, opacity: stacks.opacity(npc) });
        }
        // a dying npc lists nothing itself, but a click on it still lists the stack hidden under it
        if (!hidden) {
          clickables.push({ mesh: body, target: { kind: npc.kind, id: npc.id }, lines: stacks.lines(npc) });
        }
      }
      this.pools[group.kind].finish();
    }
    this.clickables = clickables;
    this.bodies = bodies;
    return labels;
  }

  private place(game: Game, npc: CombatNpc, progress: number, terrain: Terrain): Mesh {
    const body = this.pools[npc.kind].take();
    const center = actorAlong(npc, progress);
    body.position.copy(terrain.underActor(center));
    const now = game.ticks + progress;
    const moved = npc.position.x !== npc.previousPosition.x || npc.position.y !== npc.previousPosition.y;
    const goal: TurnGoal = {
      at: center,
      step: moved ? { from: npc.previousPosition, to: npc.position } : null,
      faceActor: npc.target === null ? null : playerMotion(npc.target, game.ticks, progress).at,
    };
    body.rotation.y = this.turning.update(npc, goal, now).radians;
    const animator = this.animators.get(body);
    animator?.show(poseOf(npc, now, moved, animator.clipSeconds("attack") ?? 0));
    showWave(body, game.options.wave);
    return body;
  }
}

// a dying npc stands until its death animation starts. The attack plays for its own length (about a tick), after
// which a moving npc walks
function poseOf(npc: CombatNpc, now: number, moved: boolean, attackSeconds: number) {
  if (npc.animatesOn !== null && now >= npc.animatesOn) {
    return { clip: "death", seconds: (now - npc.animatesOn) * TICK_SECONDS, loop: false } as const;
  }
  if (npc.dying) {
    return { clip: "stand", seconds: now * TICK_SECONDS, loop: true } as const;
  }
  if (npc.attackedOn !== null && (now - npc.attackedOn) * TICK_SECONDS < attackSeconds) {
    return { clip: "attack", seconds: (now - npc.attackedOn) * TICK_SECONDS, loop: false } as const;
  }
  return { clip: moved ? "walk" : "stand", seconds: now * TICK_SECONDS, loop: true } as const;
}
