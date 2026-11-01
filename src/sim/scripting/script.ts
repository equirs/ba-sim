import type { Command } from "../commands";
import type * as BaSim from "./module/api";
import type { ScriptSteps } from "./module/api";
import type { PlayerApi, ScriptNote } from "./player-api";
import { scriptFailure, type ScriptFailure } from "./script-failure";

export type { ScriptSteps };

/** Programmed play for a player, written with the API for their role. */
export type Script<Api extends BaSim.PlayerApi = BaSim.PlayerApi> = (api: Api) => ScriptSteps;

export type DefenderScript = Script<BaSim.DefenderApi>;

/**
 * Runs a script for a player between ticks, so it sees what a person would before clicking. An error stops the script,
 * and the wave plays on without it.
 */
export class ScriptRunner {
  private finished = false;
  private error: ScriptFailure | null = null;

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

  /** The error that stopped the script, if any. */
  get failure(): ScriptFailure | null {
    return this.error;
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
    let step: IteratorResult<readonly Command[]>;
    try {
      step = this.steps.next();
    } catch (error) {
      this.finished = true;
      this.error = scriptFailure(error, this.api.tick);
      return [];
    }
    if (step.done === true) {
      this.finished = true;
      return [];
    }
    return step.value;
  }
}
