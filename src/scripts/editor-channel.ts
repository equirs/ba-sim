import type { LineTrace } from "../sim/scripting/line-trace";
import type { ScriptFailure } from "../sim/scripting/script-failure";
import type { Seat } from "../sim/player/scroll-order";
import type { Tile } from "../sim/tile";

/** A failure of the script with the id, from the game window's wave. */
export interface FailureReport extends ScriptFailure {
  readonly scriptId: string;
}

/** Where the script with the id waited on the seat, in the game window's wave. */
export interface TraceReport {
  readonly seat: Seat;
  readonly scriptId: string;
  readonly trace: LineTrace;
}

/** A message between the game window and the script editor. */
export type EditorMessage =
  /**
   * Asks the game window to play the script with the id (empty for idle) on the seat and wave, adding the source if
   * given.
   */
  | {
      readonly type: "apply";
      readonly seat: Seat;
      readonly wave: number;
      readonly id: string;
      readonly source: string | null;
    }
  /** Asks the game window to send the failures of its wave's scripts. */
  | { readonly type: "hello" }
  /** Tells the editor the game window played the script back to the time, or restarted the wave for it. */
  | { readonly type: "applied"; readonly seat: Seat; readonly time: number; readonly restarted: boolean }
  | { readonly type: "apply-failed"; readonly seat: Seat; readonly message: string }
  | { readonly type: "failures"; readonly failures: readonly FailureReport[] }
  | { readonly type: "line-traces"; readonly traces: readonly TraceReport[] }
  /** Tells the editor the tick the game window shows. */
  | { readonly type: "shown-tick"; readonly tick: number }
  /** Asks the editor to show the seat in the slot, from 1. */
  | { readonly type: "show-seat"; readonly slot: number }
  /** Asks the game window to outline the tiles, e.g. the ones under the editor's pointer and cursor. */
  | { readonly type: "point-at-tiles"; readonly tiles: readonly Tile[] };

/** The channel between a tab's game window and the script editor it opened, which only same-origin pages can use. */
export class EditorChannel {
  private readonly channel: BroadcastChannel;

  /** Takes the game window's tab id. */
  constructor(readonly tab: string) {
    this.channel = new BroadcastChannel(`ba-sim.editor.${tab}`);
  }

  post(message: EditorMessage): void {
    this.channel.postMessage(message);
  }

  on(listener: (message: EditorMessage) => void): void {
    this.channel.addEventListener("message", (event: MessageEvent<EditorMessage>) => listener(event.data));
  }
}
