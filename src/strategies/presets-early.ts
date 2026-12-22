import type { Preset } from "../sim/scripting/preset";
import waveFiveOneOverstock from "./w5/w5-54s-def";
import oneOverstockCollector from "./w5/w5-54s-coll";
import oneOverstockMain from "./w5/w5-54s-main";
import oneOverstockSecondAttacker from "./w5/w5-54s-2a";
import oneOverstockHealer from "./w5/w5-54s-healer";
import yoloDefender from "./w5/w5-yolo-def";
import yoloCollector from "./w5/w5-yolo-coll";
import yoloMain from "./w5/w5-yolo-main";
import yoloSecondAttacker from "./w5/w5-yolo-2a";
import yoloHealer from "./w5/w5-yolo-healer";
import w1SecondAttacker from "./w1/w1-standard-2a";
import w1Coll from "./w1/w1-standard-coll";
import w1Healer from "./w1/w1-standard-healer";
import w1Main from "./w1/w1-standard-main";
import w1Def from "./w1/w1-standard-def";
import waveTwoEgglessMain from "./w2/w2-eggless-main";
import waveTwoEgglessDef from "./w2/w2-eggless-def";
import waveTwoEgglessColl from "./w2/w2-eggless-coll";
import waveTwoEggsless2a from "./w2/w2-eggless-2a";
import waveTwoEgglessHeal from "./w2/w2-eggless-healer";
import waveTwoEarliesMain from "./w2/w2-earlies-main";
import waveTwoEarlies2a from "./w2/w2-earlies-2a";
import waveTwoEarliesColl from "./w2/w2-earlies-coll";
import waveTwoEarliesDef from "./w2/w2-earlies-def";
import waveTwoEarliesHeal from "./w2/w2-earlies-healer";
import waveThreeEarliesMain from "./w3/w3-earlies-main";
import waveThreeEarlies2a from "./w3/w3-earlies-2a";
import waveThreeEarliesColl from "./w3/w3-earlies-coll";
import waveThreeEarliesDef from "./w3/w3-earlies-def";
import waveThreeEarliesHeal from "./w3/w3-earlies-healer";
import waveThreeEgglessMain from "./w3/w3-eggless-main";
import waveThreeEggless2a from "./w3/w3-eggless-2a";
import waveThreeEgglessHeal from "./w3/w3-eggless-healer";
import waveThreeEgglessDef from "./w3/w3-eggless-def";
import waveFourMain from "./w4/w4-standard-main";
import waveFour2a from "./w4/w4-standard-2a";
import waveFourColl from "./w4/w4-standard-coll";
import waveFourHealer from "./w4/w4-standard-healer";
import waveFourDef from "./w4/w4-standard-def";
import capeSecondAttacker from "./w5/w5-cape-2a";
import capeCollector from "./w5/w5-cape-coll";
import capeWaveFive from "./w5/w5-cape-def";
import capeHealer from "./w5/w5-cape-healer";
import capeMain from "./w5/w5-cape-main";

/** The presets for waves 1 to 5, in the catalog's order. */
export const EARLY_PRESETS: readonly Preset[] = [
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
    name: "54s",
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
    name: "Yolo",
    wave: 5,
    scrollOrder: "AAHCD",
    seats: {
      "main attacker": { script: yoloMain },
      "2nd attacker": { script: yoloSecondAttacker },
      healer: { script: yoloHealer },
      collector: { script: yoloCollector },
      defender: { script: yoloDefender },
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
];
