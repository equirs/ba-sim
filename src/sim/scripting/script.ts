import type { Command } from "../commands";
import type * as BaSim from "./ba-sim";
import type { ScriptSteps } from "./ba-sim";
import type { PlayerApi, ScriptNote } from "./player-api";

export type { ScriptSteps };

/** Programmed play for a player, written with the API for their role. */
export type Script<Api extends BaSim.PlayerApi = BaSim.PlayerApi> = (api: Api) => ScriptSteps;

export type DefenderScript = Script<BaSim.DefenderApi>;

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
