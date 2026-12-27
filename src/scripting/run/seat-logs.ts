import type { Seat } from "../../sim/player/scroll-order";
import type { LineTrace } from "./line-trace";
import type { ScriptFailure } from "./script-failure";
import type { MarkChange, ScriptMark } from "./script-marks";
import type { ShownTutorial } from "./tutorial-log";

/** A tile a seat's script marked. */
export interface SeatMark extends ScriptMark {
  readonly seat: Seat;
}

/** A seat's script's mark calls and the tick it ended on. */
export interface SeatMarkLog {
  readonly seat: Seat;
  readonly changes: readonly MarkChange[];
  readonly endTick: number | null;
}

/** Where a seat's script waited. */
export interface SeatTrace {
  readonly seat: Seat;
  readonly trace: LineTrace;
}

/** The error that stopped a seat's script. */
export interface SeatFailure {
  readonly seat: Seat;
  readonly failure: ScriptFailure;
}

/** The tutorials a seat's script showed, in order. */
export interface SeatTutorials {
  readonly seat: Seat;
  readonly shown: readonly ShownTutorial[];
}
