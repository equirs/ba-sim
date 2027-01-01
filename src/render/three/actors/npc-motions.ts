import type { Game } from "../../../sim/game";
import { CombatNpc } from "../../../sim/penance/combat-npcs/combat-npc";
import { Healer } from "../../../sim/penance/healers/healer";
import type { Penance } from "../../../sim/penance/penance";
import { Runner } from "../../../sim/penance/runners/runner";
import { Player } from "../../../sim/player/player";
import { actorAlong, type PlaceOf } from "../../motion/interpolate";
import { NpcWalk, type NpcMotion } from "../../motion/npc-walk";
import { playerMotion } from "../../motion/player-motion";
import type { CacheAnimations } from "../models/cache-models";
import { npcStarts, playedClip, type ClipLookup, type PlayedClip } from "./played-clips";

/** An npc's model as the tick starts. */
interface Walked {
  tick: number;
  readonly walk: NpcWalk;
}

/** Plays the penance's attacks and flinches, and moves their models, which stand still during those. */
export class NpcMotions {
  private readonly walked = new WeakMap<Penance, Walked>();

  constructor(private readonly animations: CacheAnimations) {}

  /** Returns the attack or flinch an npc shows at the time in ticks, or null for plain movement. */
  played(game: Game, npc: Penance, now: number): PlayedClip | null {
    return playedClip(npcStarts(game, npc), this.clipsOf(npc), now);
  }

  /** Returns an npc's drawn motion partway through the tick. */
  motion(game: Game, npc: Penance, progress: number): NpcMotion {
    const walk = this.walkedTo(game, npc).copy();
    this.play(game, npc, { walk, tick: game.ticks }, progress);
    return walk.motion;
  }

  /** Returns where the game's actors are drawn partway through the tick. */
  places(game: Game): PlaceOf {
    return (actor, progress) => {
      if (actor instanceof Player) {
        return playerMotion(actor, game.ticks, progress).at;
      }
      return isPenance(actor) ? this.motion(game, actor, progress).at : actorAlong(actor, progress);
    };
  }

  // the model at the start of the tick, played on from the last frame's tick, or from the npc's first step after a rewind
  private walkedTo(game: Game, npc: Penance): NpcWalk {
    let state = this.walked.get(npc);
    if (state === undefined || state.tick > game.ticks) {
      const first = npc.trail[0];
      const { x, y } = first?.from ?? npc.position;
      state = { tick: first?.tick ?? game.ticks, walk: new NpcWalk({ x: x + 0.5, y: y + 0.5 }) };
      this.walked.set(npc, state);
    }
    for (; state.tick < game.ticks; state.tick++) {
      this.play(game, npc, state);
    }
    return state.walk;
  }

  private play(game: Game, npc: Penance, { walk, tick }: Walked, progress?: number): void {
    const starts = npcStarts(game, npc);
    const clipOf = this.clipsOf(npc);
    const held = (along: number) => diesBy(npc, tick + along) || playedClip(starts, clipOf, tick + along) !== null;
    walk.play(
      npc.trail.find((step) => step.tick === tick),
      held,
      progress,
    );
  }

  private clipsOf(npc: Penance): ClipLookup {
    const clips = this.animations[kindOf(npc)]?.clips;
    return (name) => clips?.[name];
  }
}

function diesBy({ animatesOn }: Penance, now: number): boolean {
  return animatesOn !== null && now >= animatesOn;
}

function kindOf(npc: Penance): "runner" | "healer" | "fighter" | "ranger" {
  if (npc instanceof CombatNpc) {
    return npc.kind;
  }
  return npc instanceof Healer ? "healer" : "runner";
}

function isPenance(actor: object): actor is Penance {
  return actor instanceof Runner || actor instanceof Healer || actor instanceof CombatNpc;
}
