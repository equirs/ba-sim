import type { Game } from "../game";
import type { GameOptions } from "../game-options";
import { marksAt } from "./script-marks";
import {
  ScriptedGame,
  teamPlays,
  type Recording,
  type SeatMark,
  type SeatMarkLog,
  type SeatTrace,
  type Team,
} from "./scripted-game";

/** A scripted wave played out, as plain data that can cross to another thread (e.g. from a worker). */
export interface WaveRun {
  readonly recording: Recording;
  readonly traces: readonly SeatTrace[];
  readonly marks: readonly SeatMarkLog[];
}

/** Plays the wave out with the team's scripts, as a restart does, calling `onTick` after each tick. */
export function playOut(options: GameOptions, team: Team, onTick?: (game: Game) => void): WaveRun {
  const scripted = new ScriptedGame(options, teamPlays(team), team.scrollOrder, team.healerPlan ?? null);
  try {
    scripted.finish(undefined, onTick);
    return { recording: scripted.recording(), traces: scripted.traces, marks: scripted.markLogs };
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
