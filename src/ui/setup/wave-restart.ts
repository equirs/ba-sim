import { WaveRunner } from "../../restart/wave-runner";
import type { GameOptions } from "../../sim/game-options";
import { waveSeconds } from "../../sim/wave/schedule";
import type { Recording, Team } from "../../sim/scripting/scripted-game";
import type { Seat } from "../../sim/player/scroll-order";
import type { TeamSpec } from "../../scripts/team-spec";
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

/**
 * Returns the wave's restart. A team with scripts plays out in a worker first, while the buttons show the wave time it
 * reached, and the shown wave stays until it's done. A newer restart replaces a pending one, which then returns null. A
 * worker that fails plays the wave out on the page instead.
 */
export function waveRestarter(
  buttons: readonly HTMLButtonElement[],
  timeline: Timeline,
): (request: RestartRequest) => Promise<Restarted | null> {
  const runner = new WaveRunner();
  const labels = buttons.map((button) => button.textContent);
  const showProgress = (tick: number | null) =>
    buttons.forEach((button, i) => {
      button.classList.toggle("button--busy", tick !== null);
      button.replaceChildren(...(tick === null ? [labels[i]!] : progressLabel(tick)));
    });
  return async ({ options, team, spec, seat }) => {
    if (Object.keys(team.scripts ?? {}).length === 0) {
      runner.cancel();
      showProgress(null);
      return { recording: timeline.restart(options, team, seat) };
    }
    showProgress(0);
    try {
      const run = await runner.run(options, spec, showProgress);
      if (run === null) {
        return null;
      }
      showProgress(null);
      return { recording: timeline.adopt(options, team, seat, run) };
    } catch (error) {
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
