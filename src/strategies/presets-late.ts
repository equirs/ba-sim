import type { Preset } from "../sim/scripting/preset";
import waveSixFiftySeven from "./w6/w6-57s-def";
import fiftySevenCollector from "./w6/w6-57s-coll";
import fiftySevenHealer from "./w6/w6-57s-healer";
import fiftySevenMain from "./w6/w6-57s-main";
import fiftySevenSecondAttacker from "./w6/w6-57s-2a";
import waveSixSixty from "./w6/w6-60s-def";
import sixtySecondCollector from "./w6/w6-60s-coll";
import sixtySecondHealer from "./w6/w6-60s-healer";
import sixtySecondMain from "./w6/w6-60s-main";
import sixtySecondSecondAttacker from "./w6/w6-60s-2a";
import standardNineTwo from "./w9/w9-standard-2a";
import standardNineColl from "./w9/w9-standard-coll";
import standardNineDef from "./w9/w9-standard-def";
import standardNineHealer from "./w9/w9-standard-healer";
import standardNineMain from "./w9/w9-standard-main";
import blueNineTwo from "./w9/w9-blue-2a";
import blueNineColl from "./w9/w9-blue-coll";
import blueNineDef from "./w9/w9-blue-def";
import blueNineHealer from "./w9/w9-blue-healer";
import blueNineMain from "./w9/w9-blue-main";
import regSevenTwo from "./w7/w7-reg-2a";
import regSevenColl from "./w7/w7-reg-coll";
import regSevenDef from "./w7/w7-reg-def";
import regSevenHealer from "./w7/w7-reg-healer";
import regSevenMain from "./w7/w7-reg-main";
import xSevenTwo from "./w7/w7-x-2a";
import xSevenColl from "./w7/w7-x-coll";
import xSevenDef from "./w7/w7-x-def";
import xSevenHealer from "./w7/w7-x-healer";
import xSevenMain from "./w7/w7-x-main";
import noXEightTwo from "./w8/w8-no-x-2a";
import noXEightColl from "./w8/w8-no-x-coll";
import noXEightDef from "./w8/w8-no-x-def";
import noXEightHealer from "./w8/w8-no-x-healer";
import noXEightMain from "./w8/w8-no-x-main";
import xEightTwo from "./w8/w8-x-2a";
import xEightColl from "./w8/w8-x-coll";
import xEightDef from "./w8/w8-x-def";
import xEightHealer from "./w8/w8-x-healer";
import xEightMain from "./w8/w8-x-main";
import xTenTwo from "./w10/w10-x-69s-2a";
import xTenColl from "./w10/w10-x-69s-coll";
import xTenDef from "./w10/w10-x-69s-def";
import xTenHealer from "./w10/w10-x-69s-healer";
import xTenMain from "./w10/w10-x-69s-main";
import xTenSixtySixTwo from "./w10/w10-x-66s-2a";
import xTenSixtySixColl from "./w10/w10-x-66s-coll";
import xTenSixtySixDef from "./w10/w10-x-66s-def";
import xTenSixtySixHealer from "./w10/w10-x-66s-healer";
import xTenSixtySixMain from "./w10/w10-x-66s-main";
import tordontRegTen from "./w10/w10-reg-def";
import tordontRegCollector from "./w10/w10-reg-coll";
import tordontRegHealer from "./w10/w10-reg-healer";
import tordontRegMain from "./w10/w10-reg-main";
import tordontRegSecondAttacker from "./w10/w10-reg-2a";

/** The presets for waves 6 to 10, in the catalog's order. */
export const LATE_PRESETS: readonly Preset[] = [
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
    name: "X",
    wave: 8,
    scrollOrder: "AAHCD",
    seats: {
      "main attacker": { script: xEightMain },
      "2nd attacker": { script: xEightTwo },
      healer: { script: xEightHealer },
      collector: { script: xEightColl },
      defender: { script: xEightDef },
    },
  },
  {
    name: "Standard",
    wave: 9,
    scrollOrder: "AAHCD",
    seats: {
      "main attacker": { script: standardNineMain },
      "2nd attacker": { script: standardNineTwo },
      healer: { script: standardNineHealer },
      collector: { script: standardNineColl },
      defender: { script: standardNineDef },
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
    name: "X 69s",
    wave: 10,
    scrollOrder: "AAHCD",
    seats: {
      "main attacker": { script: xTenMain },
      "2nd attacker": { script: xTenTwo },
      healer: { script: xTenHealer },
      collector: { script: xTenColl },
      defender: { script: xTenDef },
    },
  },
  {
    name: "X 66s",
    wave: 10,
    scrollOrder: "AAHCD",
    seats: {
      "main attacker": { script: xTenSixtySixMain },
      "2nd attacker": { script: xTenSixtySixTwo },
      healer: { script: xTenSixtySixHealer },
      collector: { script: xTenSixtySixColl },
      defender: { script: xTenSixtySixDef },
    },
  },
];
