import type { Command } from "../commands";
import type { Game } from "../game";
import type { Player } from "../player";
import { DefenderApi, type ScriptNote } from "./defender-api";

/**
 * A script's progress. Each `yield` sends commands, the same as clicks during the tick that just ended, and resumes
 * after the next tick, when they have been applied.
 */
export type ScriptSteps<Result = void> = Generator<readonly Command[], Result, void>;

/** Programmed play for a defender, written with the {@link DefenderApi}. */
export type DefenderScript = (d: DefenderApi) => ScriptSteps;

/** Runs a script for a player between ticks, so it sees what a person would before clicking. */
export class ScriptRunner {
  private readonly steps: ScriptSteps;
  private readonly api: DefenderApi;
  private finished = false;

  constructor(game: Game, player: Player, script: DefenderScript) {
    this.api = new DefenderApi(game, player);
    this.steps = script(this.api);
  }

  get notes(): readonly ScriptNote[] {
    return this.api.notes;
  }

  get isFinished(): boolean {
    return this.finished;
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
