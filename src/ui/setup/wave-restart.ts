import { WaveRunner } from "../../restart/wave-runner";
import type { GameOptions } from "../../sim/game-options";
import { waveSeconds } from "../../sim/wave/schedule";
import type { WaveRun } from "../../scripting/run/wave-run";
import type { Recording, Team } from "../../scripting/run/scripted-game";
import type { Seat } from "../../sim/player/scroll-order";
import type { TeamSpec } from "../../script-library/team-spec";
import type { Timeline } from "../../timeline";

/** A restart's settings and team, with the team also as plain data for the worker. */
export interface RestartRequest {
  readonly options: GameOptions;
  readonly team: Team;
  readonly spec: TeamSpec;
  readonly seat: Seat;
}

/** A finished restart, with the recording of its played-out wave or null for a team without scripts. */
export interface Restarted {
  readonly recording: Recording | null;
}

/** What a restart looks for, playing seed after seed until a wave has it. */
export interface SeedSearch {
  readonly wanted: (run: WaveRun) => boolean;
  /** Runs before each try with the number of tries so far, and returns whether to go on. */
  readonly onTry: (tried: number) => boolean;
}

/** Restarts the wave, or looks for a seed first. Resolves false if a newer restart replaced it or no seed was found. */
export type RestartWave = (search?: SeedSearch) => Promise<boolean>;

/**
 * Returns the wave's restart. A team with scripts plays out in a worker first, while the buttons show the wave time it
 * reached, and the shown wave stays until it's done. A newer restart replaces a pending one, which then returns null. A
 * worker that fails plays the wave out on the page instead. A search returns null without a seed, and throws if the
 * worker fails.
 */
export function waveRestarter(
  buttons: readonly HTMLButtonElement[],
  timeline: Timeline,
): (request: RestartRequest, search?: SeedSearch) => Promise<Restarted | null> {
  const runner = new WaveRunner();
  const labels = buttons.map((button) => button.textContent);
  const showProgress = (tick: number | null) =>
    buttons.forEach((button, i) => {
      button.classList.toggle("button--busy", tick !== null);
      button.replaceChildren(...(tick === null ? [labels[i]!] : progressLabel(tick)));
    });
  // plays seeds from the options' on. A run of null means a newer restart took over, which shows its own progress
  const findRun = async ({ options, spec }: RestartRequest, search: SeedSearch): Promise<WaveRun | null> => {
    for (let tried = 0; search.onTry(tried); tried++) {
      const run = await runner.run({ ...options, seed: options.seed + tried }, spec, showProgress);
      if (run === null || search.wanted(run)) {
        return run;
      }
    }
    showProgress(null);
    return null;
  };
  return async (request, search) => {
    const { options, team, spec, seat } = request;
    if (Object.keys(team.scripts ?? {}).length === 0) {
      runner.cancel();
      showProgress(null);
      return { recording: timeline.restart(options, team, seat) };
    }
    showProgress(0);
    try {
      const run = await (search ? findRun(request, search) : runner.run(options, spec, showProgress));
      if (run === null) {
        return null;
      }
      showProgress(null);
      return { recording: timeline.adopt(run.recording.options, team, seat, run) };
    } catch (error) {
      if (search !== undefined) {
        showProgress(null);
        throw error;
      }
      console.error("The wave worker failed, so the wave plays out on the page", error);
      showProgress(null);
      return { recording: timeline.restart(options, team, seat) };
    }
  };
}

// the word hides while the button shares its row, where only the time fits
function progressLabel(tick: number): (Node | string)[] {
  const word = document.createElement("span");
  word.className = "restart-word";
  word.textContent = "Restarting… ";
  return [word, `${waveSeconds(tick).toFixed(1)}s`];
}
