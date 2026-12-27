import type { Command } from "../sim/commands/commands";
import type * as BaSim from "../ba-sim/core/api";
import type { ScriptSteps } from "../ba-sim/core/api";
import type { PlayerApi, ScriptNote } from "./api/player-api";
import type { LineTrace, ScriptEnd } from "./run/line-trace";
import { scriptFailure, type ScriptFailure } from "./run/script-failure";
import { shownSpans, type ShownTutorial } from "./run/tutorial-log";
import { marksAt, type MarkChange, type ScriptMark } from "./run/script-marks";

export type { ScriptSteps };

/** Programmed play for a player, written with the API for their role. */
export type Script<Api extends BaSim.PlayerApi = BaSim.PlayerApi> = (api: Api) => ScriptSteps;

export type AttackerScript = Script<BaSim.AttackerApi>;
export type CollectorScript = Script<BaSim.CollectorApi>;
export type DefenderScript = Script<BaSim.DefenderApi>;
export type HealerScript = Script<BaSim.HealerApi>;
/** A script for any role, which runs with the API of its seat's role. */
export type RoleScript = Script | AttackerScript | CollectorScript | DefenderScript | HealerScript;

/**
 * Runs a script for a player between ticks, so it sees what a person would before clicking. An error stops the script,
 * and the wave plays on without it.
 */
export class ScriptRunner {
  private finished = false;
  // clicks the script sent before the seat's first call, which go out once it's made
  private held: readonly Command[] | null = null;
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

  /** Returns the script's mark calls and the tick it ended on, which {@link marksAt} reads. */
  get markLog(): { readonly changes: readonly MarkChange[]; readonly endTick: number | null } {
    return { changes: this.api.markChanges, endTick: this.ended?.tick ?? null };
  }

  /** Returns the tutorials the script showed. They outlast a script that finishes, but not one that is stopped. */
  get tutorials(): ShownTutorial[] {
    return shownSpans(this.api.tutorials, this.ended?.how === "stopped" ? this.ended.tick : null);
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

  /**
   * Runs the script to its next wait and returns the commands it sent, for the coming tick, after any horn call it owes,
   * since a call drops the action the player walks to. Clicks sent before a first call the seat must make first wait
   * until a tick after it.
   */
  next(): readonly Command[] {
    if (this.held === null) {
      const sent = this.step();
      if (sent.length > 0 && this.api.holdsForFirstCall) {
        this.held = sent;
        return this.api.dueCalls([]);
      }
      return [...this.api.dueCalls(sent), ...sent];
    }
    if (this.api.holdsForFirstCall) {
      return this.api.dueCalls([]);
    }
    const held = this.held;
    this.held = null;
    return [...this.api.dueCalls(held), ...held];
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
