import type { Preset } from "../sim/scripting/preset";
import type { ScriptInfo } from "../sim/scripting/script-info";
import callerAttacker from "./caller-attacker";
import callerCollector from "./caller-collector";
import callerHealer from "./caller-healer";
import standInAttacker from "./stand-in-attacker";
import waveFiveOneOverstock from "./w5-no-x-def";
import oneOverstockCollector from "./w5-no-x-coll";
import oneOverstockMain from "./w5-no-x-main";
import oneOverstockSecondAttacker from "./w5-no-x-2a";
import oneOverstockHealer from "./w5-no-x-healer";
import w1SecondAttacker from "./w1-2a";
import w1Coll from "./w1-coll";
import w1Healer from "./w1-healer";
import w1Main from "./w1-main";
import w1Def from "./w1-def";
import waveTwoEgglessMain from "./w2-eggless-main";
import waveTwoEgglessDef from "./w2-eggless-def";
import waveTwoEgglessColl from "./w2-eggless-coll";
import waveTwoEggsless2a from "./w2-eggless-2a";
import waveTwoEgglessHeal from "./w2-eggless-healer";
import waveTwoEarliesMain from "./w2-earlies-main";
import waveTwoEarlies2a from "./w2-earlies-2a";
import waveTwoEarliesColl from "./w2-earlies-coll";
import waveTwoEarliesDef from "./w2-earlies-def";
import waveTwoEarliesHeal from "./w2-earlies-healer";
import waveThreeEarliesMain from "./w3-earlies-main";
import waveThreeEarlies2a from "./w3-earlies-2a";
import waveThreeEarliesColl from "./w3-earlies-coll";
import waveThreeEarliesDef from "./w3-earlies-def";
import waveThreeEarliesHeal from "./w3-earlies-healer";
import waveThreeEgglessMain from "./w3-eggless-main";
import waveThreeEggless2a from "./w3-eggless-2a";
import waveThreeEgglessHeal from "./w3-eggless-healer";
import waveThreeEgglessDef from "./w3-eggless-def";
import waveFourMain from "./w4-main";
import waveFour2a from "./w4-2a";
import waveFourColl from "./w4-coll";
import waveFourHealer from "./w4-healer";
import waveFourDef from "./w4-def";
import capeSecondAttacker from "./w5-cape-2a";
import capeCollector from "./w5-cape-coll";
import capeWaveFive from "./w5-cape-def";
import capeHealer from "./w5-cape-healer";
import capeMain from "./w5-cape-main";
import waveSixFiftySeven from "./w6-57s";
import fiftySevenCollector from "./w6-57s-collector";
import fiftySevenHealer from "./w6-57s-healer";
import fiftySevenMain from "./w6-57s-main";
import fiftySevenSecondAttacker from "./w6-57s-second-attacker";
import waveSixSixty from "./w6-60s";
import sixtySecondCollector from "./w6-60s-collector";
import sixtySecondHealer from "./w6-60s-healer";
import sixtySecondMain from "./w6-60s-main";
import sixtySecondSecondAttacker from "./w6-60s-second-attacker";
import blueNineTwo from "./w9-blue-2a";
import blueNineColl from "./w9-blue-coll";
import blueNineDef from "./w9-blue-def";
import blueNineHealer from "./w9-blue-healer";
import blueNineMain from "./w9-blue-main";
import regSevenTwo from "./w7-reg-2a";
import regSevenColl from "./w7-reg-coll";
import regSevenDef from "./w7-reg-def";
import regSevenHealer from "./w7-reg-healer";
import regSevenMain from "./w7-reg-main";
import xSevenTwo from "./w7-x-2a";
import xSevenColl from "./w7-x-coll";
import xSevenDef from "./w7-x-def";
import xSevenHealer from "./w7-x-healer";
import xSevenMain from "./w7-x-main";
import noXEightTwo from "./w8-no-x-2a";
import noXEightColl from "./w8-no-x-coll";
import noXEightDef from "./w8-no-x-def";
import noXEightHealer from "./w8-no-x-healer";
import noXEightMain from "./w8-no-x-main";
import tordontDoubleTen from "./w10-x-def";
import tordontRegTen from "./w10-reg-def";
import tordontRegCollector from "./w10-reg-coll";
import tordontRegHealer from "./w10-reg-healer";
import tordontRegMain from "./w10-reg-main";
import tordontRegSecondAttacker from "./w10-reg-2a";

/** The presets the UI can play, by wave, then from the easiest (slowest) strat to the hardest. */
export const PRESETS: readonly Preset[] = [
  {
    name: "Standard",
    wave: 1,
    scrollOrder: "AAHCD",
    seats: {
      "main attacker": { script: w1Main },
      "2nd attacker": { script: w1SecondAttacker },
      healer: { script: w1Healer },
      collector: { script: w1Coll },
      defender: { script: w1Def },
    },
  },
  {
    name: "Eggless",
    wave: 2,
    scrollOrder: "AAHCD",
    seats: {
      "main attacker": { script: waveTwoEgglessMain },
      "2nd attacker": { script: waveTwoEggsless2a },
      collector: { script: waveTwoEgglessColl },
      healer: { script: waveTwoEgglessHeal },
      defender: { script: waveTwoEgglessDef },
    },
  },
  {
    name: "Earlies",
    wave: 2,
    scrollOrder: "AAHCD",
    seats: {
      "main attacker": { script: waveTwoEarliesMain },
      "2nd attacker": { script: waveTwoEarlies2a },
      collector: { script: waveTwoEarliesColl },
      healer: { script: waveTwoEarliesHeal },
      defender: { script: waveTwoEarliesDef },
    },
  },
  {
    name: "Eggless",
    wave: 3,
    scrollOrder: "AAHCD",
    seats: {
      "main attacker": { script: waveThreeEgglessMain },
      "2nd attacker": { script: waveThreeEggless2a },
      collector: { script: waveTwoEgglessColl },
      healer: { script: waveThreeEgglessHeal },
      defender: { script: waveThreeEgglessDef },
    },
  },
  {
    name: "Earlies",
    wave: 3,
    scrollOrder: "AAHCD",
    seats: {
      "main attacker": { script: waveThreeEarliesMain },
      "2nd attacker": { script: waveThreeEarlies2a },
      collector: { script: waveThreeEarliesColl },
      healer: { script: waveThreeEarliesHeal },
      defender: { script: waveThreeEarliesDef },
    },
  },
  {
    name: "Standard",
    wave: 4,
    scrollOrder: "AAHCD",
    seats: {
      "main attacker": { script: waveFourMain },
      "2nd attacker": { script: waveFour2a },
      healer: { script: waveFourHealer },
      collector: { script: waveFourColl },
      defender: { script: waveFourDef },
    },
  },
  {
    name: "No X",
    wave: 5,
    scrollOrder: "AAHCD",
    seats: {
      "main attacker": { script: oneOverstockMain },
      "2nd attacker": { script: oneOverstockSecondAttacker },
      healer: { script: oneOverstockHealer },
      collector: { script: oneOverstockCollector },
      defender: { script: waveFiveOneOverstock },
    },
  },
  {
    name: "Cape",
    wave: 5,
    scrollOrder: "AAHCD",
    seats: {
      "main attacker": { script: capeMain },
      "2nd attacker": { script: capeSecondAttacker },
      healer: { script: capeHealer },
      collector: { script: capeCollector },
      defender: { script: capeWaveFive },
    },
  },
  {
    name: "60s",
    wave: 6,
    scrollOrder: "AAHCD",
    seats: {
      "main attacker": { script: sixtySecondMain },
      "2nd attacker": { script: sixtySecondSecondAttacker },
      healer: { script: sixtySecondHealer },
      collector: { script: sixtySecondCollector },
      defender: { script: waveSixSixty },
    },
  },
  {
    name: "57s",
    wave: 6,
    scrollOrder: "AAHCD",
    seats: {
      "main attacker": { script: fiftySevenMain },
      "2nd attacker": { script: fiftySevenSecondAttacker },
      collector: { script: fiftySevenCollector },
      healer: { script: fiftySevenHealer },
      defender: { script: waveSixFiftySeven },
    },
  },
  {
    name: "Reg",
    wave: 7,
    scrollOrder: "AAHCD",
    seats: {
      "main attacker": { script: regSevenMain },
      "2nd attacker": { script: regSevenTwo },
      healer: { script: regSevenHealer },
      collector: { script: regSevenColl },
      defender: { script: regSevenDef },
    },
  },
  {
    name: "X",
    wave: 7,
    scrollOrder: "AAHCD",
    seats: {
      "main attacker": { script: xSevenMain },
      "2nd attacker": { script: xSevenTwo },
      healer: { script: xSevenHealer },
      collector: { script: xSevenColl },
      defender: { script: xSevenDef },
    },
  },
  {
    name: "No X",
    wave: 8,
    scrollOrder: "AAHCD",
    seats: {
      "main attacker": { script: noXEightMain },
      "2nd attacker": { script: noXEightTwo },
      healer: { script: noXEightHealer },
      collector: { script: noXEightColl },
      defender: { script: noXEightDef },
    },
  },
  {
    name: "Blue",
    wave: 9,
    scrollOrder: "AAHCD",
    seats: {
      "main attacker": { script: blueNineMain },
      "2nd attacker": { script: blueNineTwo },
      healer: { script: blueNineHealer },
      collector: { script: blueNineColl },
      defender: { script: blueNineDef },
    },
  },
  {
    name: "Reg",
    wave: 10,
    scrollOrder: "AAHCD",
    seats: {
      "main attacker": { script: tordontRegMain },
      "2nd attacker": { script: tordontRegSecondAttacker },
      healer: { script: tordontRegHealer },
      collector: { script: tordontRegCollector },
      defender: { script: tordontRegTen },
    },
  },
  {
    name: "X",
    wave: 10,
    scrollOrder: "AAHCD",
    seats: {
      "main attacker": { script: callerAttacker },
      "2nd attacker": { script: standInAttacker },
      healer: { script: callerHealer },
      collector: { script: callerCollector },
      defender: { script: tordontDoubleTen },
    },
  },
];

/** The built-in scripts, each in a preset. */
export const SCRIPTS: readonly ScriptInfo[] = [
  ...new Set(PRESETS.flatMap((p) => Object.values(p.seats).map((seat) => seat.script))),
];

/** Returns the preset with the name. */
/** Returns the preset with the name, on the wave if given, else on the first wave that has one. */
export function preset(name: string, wave?: number): Preset {
  const found = PRESETS.find((p) => p.name === name && (wave === undefined || p.wave === wave));
  if (found === undefined) {
    throw new Error(`No preset named ${name}`);
  }
  return found;
}

/** Returns a key that names the preset among all waves, since names repeat across waves (e.g. Earlies). */
export function presetKey({ name, wave }: Preset): string {
  return `${wave}:${name}`;
}
