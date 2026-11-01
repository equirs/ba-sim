import type { Preset } from "../sim/scripting/preset";
import type { ScriptInfo } from "../sim/scripting/script-info";
import { collectorWaiting } from "./collector";
import { waveOneCaveBlock } from "./wave-1";
import { soloWaveFour } from "./wave-4";
import { attackerBlockingLastWest, capeWaveFive, mainStallingWithCape } from "./wave-5";
import { waveSixFiftySeven, waveSixSixty } from "./wave-6";
import { COLLECTOR_TILE, multiLastWestRunner, waveNineSeventyFive } from "./wave-9";
import { tordontDoubleTen, tordontRegTen } from "./wave-10";

/** The presets the UI can play, by wave. */
export const PRESETS: readonly Preset[] = [
  {
    name: "Cave block",
    wave: 1,
    summary: "Def drops center food and Shir ms, blocks 2nd runner w, multikills at 24",
    scrollOrder: "AAHCD",
    defender: { script: waveOneCaveBlock },
  },
  {
    name: "Solo 42s",
    wave: 4,
    summary: "Def no-log method, doesn't require coll to block w runners",
    scrollOrder: "AAHCD",
    defender: { script: soloWaveFour },
  },
  {
    name: "Cape 45s",
    wave: 5,
    summary: "6x OS. Main extends call to 39.0, def does mid start and combat-resets at 30. 2a blocks last w runner",
    scrollOrder: "AAHCD",
    defender: { script: capeWaveFive },
    teammates: {
      "main attacker": { script: mainStallingWithCape },
      "2nd attacker": { script: attackerBlockingLastWest },
    },
  },
  {
    name: "57s",
    wave: 6,
    summary: "3x OS. Def starts mid, hides from 36s and 42s healers",
    scrollOrder: "AAHCD",
    defender: { script: waveSixFiftySeven },
    teammates: { collector: { script: collectorWaiting } },
  },
  {
    name: "60s",
    wave: 6,
    summary: "2x OS. Def starts east and lures 6s, multikill by 54",
    scrollOrder: "AAHCD",
    defender: { script: waveSixSixty },
    teammates: { collector: { script: collectorWaiting } },
  },
  {
    name: "75s",
    wave: 9,
    summary:
      "2x OS + alch. Def hides from 18s healer, brings rps to horn of glory. Coll renders from east cannon. 2a multis if last runner w",
    scrollOrder: "AAHCD",
    defender: { script: waveNineSeventyFive },
    teammates: {
      collector: { script: collectorWaiting, params: { at: COLLECTOR_TILE } },
      "2nd attacker": { script: multiLastWestRunner },
    },
  },
  {
    name: "Tordont reg",
    wave: 10,
    summary: "Reg variant of 2x Tordont. Def lures 60s healer",
    scrollOrder: "AAHCD",
    defender: { script: tordontRegTen },
  },
  {
    name: "Tordont dbl",
    wave: 10,
    summary: "2x OS. Runners require render to auto-multi. Def lures 54s healer",
    scrollOrder: "AAHCD",
    defender: { script: tordontDoubleTen },
  },
];

/** The built-in scripts, each in a preset. */
export const SCRIPTS: readonly ScriptInfo[] = [
  ...new Set(
    PRESETS.flatMap((p) => [p.defender.script, ...Object.values(p.teammates ?? {}).map((seat) => seat.script)]),
  ),
];

/** Returns the preset with the name. */
export function preset(name: string): Preset {
  const found = PRESETS.find((p) => p.name === name);
  if (found === undefined) {
    throw new Error(`No preset named ${name}`);
  }
  return found;
}
