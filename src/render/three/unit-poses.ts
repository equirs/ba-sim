import type { Game } from "../../sim/game";
import type { Healer } from "../../sim/healers/healer";
import type { Player } from "../../sim/player";
import type { Runner } from "../../sim/runners/runner";
import { sameTile } from "../../sim/tile";
import type { Clip, ClipName, Pose } from "./model-animations";

const TICK_SECONDS = 0.6;

/** Picks the poses of the player and runners, remembering when each unit's standing or moving pose began. */
export class UnitPoses {
  private readonly movement = new WeakMap<object, { readonly clip: ClipName; readonly since: number }>();

  /** Returns the player's action animation while it plays, else a pose for how far they moved this tick. */
  player(game: Game, player: Player, progress: number, clips: Partial<Record<ClipName, Clip>>): Pose {
    const now = (game.ticks + progress) * TICK_SECONDS;
    const action = player.animation;
    const clip = action === null ? undefined : clips[action.kind];
    if (action !== null && clip !== undefined && now - action.tick * TICK_SECONDS < clip.seconds) {
      return { clip: action.kind, seconds: now - action.tick * TICK_SECONDS, loop: false };
    }
    const steps = player.stepsThisTick.length;
    return this.moving(player, steps === 0 ? "stand" : steps === 1 ? "walk" : "run", now);
  }

  /** Returns a dead runner's death animation, else its standing or walking pose. */
  runner(game: Game, runner: Runner, progress: number): Pose {
    const now = (game.ticks + progress) * TICK_SECONDS;
    if (runner.diedOn !== null) {
      return { clip: "death", seconds: now - runner.diedOn * TICK_SECONDS, loop: false };
    }
    return this.moving(runner, sameTile(runner.previousPosition, runner.position) ? "stand" : "walk", now);
  }

  /** Returns a dead healer's death animation, else its standing or walking pose. */
  healer(game: Game, healer: Healer, progress: number): Pose {
    const now = (game.ticks + progress) * TICK_SECONDS;
    if (healer.diedOn !== null) {
      return { clip: "death", seconds: now - healer.diedOn * TICK_SECONDS, loop: false };
    }
    return this.moving(healer, sameTile(healer.previousPosition, healer.position) ? "stand" : "walk", now);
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
