import type { Game } from "../../sim/game";
import type { GameOptions } from "../../sim/game-options";
import { marksAt } from "./script-marks";
import { ScriptedGame, teamPlays, type Recording, type Team } from "./scripted-game";
import type { SeatMark, SeatMarkLog, SeatTrace, SeatTutorials } from "./seat-logs";

/** A scripted wave played out, as plain data that can cross to another thread (e.g. from a worker). */
export interface WaveRun {
  readonly recording: Recording;
  readonly traces: readonly SeatTrace[];
  readonly marks: readonly SeatMarkLog[];
  readonly tutorials: readonly SeatTutorials[];
}

/** Plays the wave out with the team's scripts, as a restart does, calling `onTick` after each tick. */
export function playOut(options: GameOptions, team: Team, onTick?: (game: Game) => void): WaveRun {
  const scripted = new ScriptedGame(options, teamPlays(team), team.scrollOrder, team.healerPlan ?? null);
  try {
    scripted.finish(undefined, onTick);
    const { traces, markLogs: marks, tutorials } = scripted;
    return { recording: scripted.recording(), traces, marks, tutorials };
  } finally {
    scripted.dispose();
  }
}

/** Returns the tiles the run's scripts had marked once the tick finished. */
export function runMarksAt(run: WaveRun, tick: number): SeatMark[] {
  return run.marks.flatMap(({ seat, changes, endTick }) =>
    marksAt(changes, tick, endTick).map((mark) => ({ seat, ...mark })),
  );
}
