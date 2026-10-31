import type { ScriptedWave } from "../sim/scripting/scripted-game";
import { collectorWaiting } from "./collector";
import { waveOneCaveBlock } from "./wave-1";
import { soloWaveFour } from "./wave-4";
import { capeWaveFive } from "./wave-5";
import { waveSixFiftySeven, waveSixSixty } from "./wave-6";
import { waveNineSeventyFive, waveNineTeammates } from "./wave-9";
import { tordontDoubleTen, tordontRegTen } from "./wave-10";

/** A strategy the UI can play for its wave. */
export interface Strategy extends ScriptedWave {
  readonly name: string;
  readonly wave: number;
}

export const STRATEGIES: readonly Strategy[] = [
  { name: "Cave block", wave: 1, script: waveOneCaveBlock },
  { name: "Solo 42s", wave: 4, script: soloWaveFour() },
  { name: "Cape 45s", wave: 5, ...capeWaveFive() },
  { name: "57s", wave: 6, script: waveSixFiftySeven(), teammates: [collectorWaiting()] },
  { name: "60s", wave: 6, script: waveSixSixty(), teammates: [collectorWaiting()] },
  { name: "75s", wave: 9, script: waveNineSeventyFive(), teammates: waveNineTeammates() },
  { name: "Tordont reg", wave: 10, script: tordontRegTen() },
  { name: "Tordont dbl", wave: 10, script: tordontDoubleTen() },
];
