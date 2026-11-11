import type { Command } from "../commands";
import type * as BaSim from "./module/core/api";
import type { ScriptSteps } from "./module/core/api";
import type { PlayerApi, ScriptNote } from "./player-api";
import type { LineTrace, ScriptEnd } from "./line-trace";
import { scriptFailure, type ScriptFailure } from "./script-failure";
import { marksAt, type ScriptMark } from "./script-marks";

export type { ScriptSteps };

/** Programmed play for a player, written with the API for their role. */
export type Script<Api extends BaSim.PlayerApi = BaSim.PlayerApi> = (api: Api) => ScriptSteps;

export type DefenderScript = Script<BaSim.DefenderApi>;
export type HealerScript = Script<BaSim.HealerApi>;
/** A script for any role, which runs with the API of its seat's role. */
export type RoleScript = Script | DefenderScript | HealerScript;

/**
 * Runs a script for a player between ticks, so it sees what a person would before clicking. An error stops the script,
 * and the wave plays on without it.
 */
export class ScriptRunner {
  private finished = false;
  private error: ScriptFailure | null = null;
  /** How the script ended, whose tick clears its marks. */
  private ended: ScriptEnd | null = null;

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

  /** Returns the tiles the script has marked once the tick has finished. */
  marksAt(tick: number): ScriptMark[] {
    return marksAt(this.api.markChanges, tick, this.ended?.tick ?? null);
  }

  get trace(): LineTrace {
    return { waits: this.api.waits, end: this.ended };
  }

  /** The error that stopped the script, if any. */
  get failure(): ScriptFailure | null {
    return this.error;
  }

  /** Ends the script where it is, running its cleanup (e.g. `finally` blocks). */
  stop(): void {
    if (!this.finished) {
      this.end("stopped");
      this.steps.return();
    }
  }

  /** Runs the script to its next wait and returns the commands it sent, for the coming tick, with any horn call it owes. */
  next(): readonly Command[] {
    return [...this.step(), ...this.api.dueCalls()];
  }

  private step(): readonly Command[] {
    if (this.finished) {
      return [];
    }
    let step: IteratorResult<readonly Command[]>;
    try {
      step = this.steps.next();
    } catch (error) {
      this.end("failed");
      this.error = scriptFailure(error, this.api.tick);
      return [];
    }
    if (step.done === true) {
      this.end("finished");
      return [];
    }
    return step.value;
  }

  private end(how: ScriptEnd["how"]): void {
    this.finished = true;
    this.ended = { tick: this.api.tick, how };
  }
}
