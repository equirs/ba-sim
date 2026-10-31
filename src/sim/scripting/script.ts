import type { Command } from "../commands";
import type { DefenderApi } from "./defender-api";
import type { PlayerApi, ScriptNote } from "./player-api";

/**
 * A script's progress. Each `yield` sends commands, the same as clicks during the tick that just ended, and resumes
 * after the next tick, when they have been applied.
 */
export type ScriptSteps<Result = void> = Generator<readonly Command[], Result, void>;

/** Programmed play for a player, written with the API for their role. */
export type Script<Api extends PlayerApi = PlayerApi> = (api: Api) => ScriptSteps;

export type DefenderScript = Script<DefenderApi>;

/** Runs a script for a player between ticks, so it sees what a person would before clicking. */
export class ScriptRunner {
  private finished = false;

  /** Takes the steps of a script started with the API. */
  constructor(
    private readonly api: PlayerApi,
    private readonly steps: ScriptSteps,
  ) {}

  get notes(): readonly ScriptNote[] {
    return this.api.notes;
  }

  get isFinished(): boolean {
    return this.finished;
  }

  /** Ends the script where it is, running its cleanup (e.g. `finally` blocks). */
  stop(): void {
    if (!this.finished) {
      this.finished = true;
      this.steps.return();
    }
  }

  /** Runs the script to its next wait and returns the commands it sent, for the coming tick. */
  next(): readonly Command[] {
    if (this.finished) {
      return [];
    }
    const step = this.steps.next();
    if (step.done === true) {
      this.finished = true;
      return [];
    }
    return step.value;
  }
}
