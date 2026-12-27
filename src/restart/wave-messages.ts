import type { GameOptions } from "../sim/game-options";
import type { WaveRun } from "../scripting/run/wave-run";
import type { TeamSpec } from "../script-library/team-spec";

/** Asks the wave worker to play a wave out with the team's scripts. */
export interface WaveRequest {
  readonly id: number;
  readonly options: GameOptions;
  readonly team: TeamSpec;
}

/** The wave worker's progress on a request, then its run or why it failed. */
export type WaveReply =
  | { readonly id: number; readonly type: "progress"; readonly tick: number }
  | { readonly id: number; readonly type: "done"; readonly run: WaveRun }
  | { readonly id: number; readonly type: "error"; readonly message: string };
