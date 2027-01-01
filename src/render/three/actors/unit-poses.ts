import type { Healer } from "../../../sim/penance/healers/healer";
import type { Player } from "../../../sim/player/player";
import type { Runner } from "../../../sim/penance/runners/runner";
import type { ActorTurn } from "./actor-turning";
import type { Clip, ClipName, Pose } from "../models/model-animations";
import type { PlayedClip } from "./played-clips";

const TICK_SECONDS = 0.6;
const STILL: ActorTurn = { radians: 0, turning: false, walkClip: null };

/** A player's turn, and the tiles their model moves a tick where that isn't the steps they took. */
export interface PlayerTurn extends ActorTurn {
  readonly pace?: number;
}

// penance have no sidestep or turn animations, so the client shows their walk for those too
function npcClip({ turning, walkClip }: ActorTurn): ClipName {
  return walkClip !== null || turning ? "walk" : "stand";
}

function playerClip(turn: ActorTurn, pace: number, clips: Partial<Record<ClipName, Clip>>): ClipName {
  if (pace === 0) {
    return turn.turning && clips.turn !== undefined ? "turn" : "stand";
  }
  const step = turn.walkClip ?? "walk";
  if (step === "walk") {
    return pace > 1 ? "run" : "walk";
  }
  return clips[step] === undefined ? "walk" : step;
}

/** Picks the poses of the player and runners, remembering when each unit's standing or moving pose began. */
export class UnitPoses {
  private readonly movement = new WeakMap<object, { readonly clip: ClipName; readonly since: number }>();

  /**
   * Returns a dead player's death animation, or the clip the player shows, else a pose for how far they moved this tick
   * and the way they face. A player who runs forward runs, and any other step shows the walk's sidestep or backstep.
   */
  player(
    ticks: number,
    player: Player,
    { clips, played = null }: { clips: Partial<Record<ClipName, Clip>>; played?: PlayedClip | null },
    turn: PlayerTurn = STILL,
  ): Pose {
    const now = ticks * TICK_SECONDS;
    const { diedOn } = player.health;
    if (diedOn !== null) {
      return { clip: "death", seconds: now - diedOn * TICK_SECONDS, loop: false };
    }
    const { pace = player.stepsThisTick.length } = turn;
    const movement = this.moving(player, playerClip(turn, pace, clips), now);
    if (played === null) {
      return movement;
    }
    return clips[played.clip]?.blends === undefined ? { ...played, loop: false } : { ...movement, over: played };
  }

  /** Returns a dead runner's or healer's death animation, or the clip it shows, else its moving pose. */
  npc(ticks: number, npc: Runner | Healer, turn: ActorTurn = STILL, played: PlayedClip | null = null): Pose {
    const now = ticks * TICK_SECONDS;
    if (npc.animatesOn !== null && now >= npc.animatesOn * TICK_SECONDS) {
      return { clip: "death", seconds: now - npc.animatesOn * TICK_SECONDS, loop: false };
    }
    const movement = this.moving(npc, npcClip(turn), now);
    return played === null ? movement : { ...played, loop: false };
  }

  // a looping pose, timed from when the unit took it up; a rewind (e.g. on the timeline) starts it over
  private moving(unit: object, clip: ClipName, now: number): Pose {
    let state = this.movement.get(unit);
    if (state === undefined || state.clip !== clip || state.since > now) {
      state = { clip, since: now };
      this.movement.set(unit, state);
    }
    return { clip, seconds: now - state.since, loop: true };
  }
}
