import type { Preset } from "../sim/scripting/preset";
import { EAST_OF_TRAP } from "../sim/scripting/module/tiles";
import type { ScriptInfo } from "../sim/scripting/script-info";
import collectorWaiting from "./collector-waiting";
import standInAttacker from "./stand-in-attacker";
import standInFighters from "./stand-in-fighters";
import standInRangers from "./stand-in-rangers";
import waveFiveOneOverstock from "./w5-1x-54s";
import oneOverstockHealer from "./w5-1x-54s-healer";
import w1Coll from "./w1-coll";
import w1Healer from "./w1-healer";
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
import soloWaveFour from "./w4-solo-42s";
import attackerBlockingLastWest from "./w5-block-last-west";
import capeWaveFive from "./w5-cape-45s";
import mainStallingWithCape from "./w5-cape-main";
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
import { COLLECTOR_TILE } from "./w9-75s";
import multiLastWestRunner from "./w9-2a-last-west";
import waveNineSeventyFive from "./w9-75s";
import tordontDoubleTen from "./w10-tordont-dbl";
import tordontRegTen from "./w10-tordont-reg";
import tordontRegCollector from "./w10-tordont-reg-collector";
import tordontRegHealer from "./w10-tordont-reg-healer";
import tordontRegMain from "./w10-tordont-reg-main";
import tordontRegSecondAttacker from "./w10-tordont-reg-second-attacker";

/** The presets the UI can play, by wave. */
export const PRESETS: readonly Preset[] = [
  {
    name: "Standard",
    wave: 1,
    summary:
      "Usual method in funs. Coll blocks 2nd runner w, def drops trap food and Shir ms, multikills at 24. Heal 1-1",
    scrollOrder: "AAHCD",
    seats: {
      "main attacker": { script: standInFighters },
      "2nd attacker": { script: standInRangers },
      healer: { script: w1Healer },
      collector: { script: w1Coll },
      defender: { script: w1Def },
    },
  },
  {
    name: "Eggless",
    wave: 2,
    summary: "",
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
    summary:
      "36.0 by the first egg call. Main skips arrows, tags the 6s fighter with the blowpipe and claw specs it, specs the 24s fighter and shrinks at 30.0. 2a takes rangers and claw specs the 24s ranger and 30s fighter. Heal 2-2-4. Red: coll takes 2 reds from the 6s fighter, def hides from the 6s healer and drops good food only, both shoot a runner from the west cannon at 30.0. Blue: coll blocks a west 6s runner and shoots a blue at a runner from the east cannon at 23.4, def drops 1e of Shir ms and steps off at 13.8. Green: heal 2(14.4)-2(15)-4 so healers die by 30, feeding off runner paths, waits by (37,46) for the 18s and leaves it in time to block the 24s runner 1e of spawn. Coll blocks a west 6s runner and loads 2 greens west. Def drops trap food, a bad food trail and Shir ms, blocks the 12s runner 1w of spawn at 14.4, shoots the 24s runner as soon as a green is ready, then shoots again with the coll at 30.0 or once its shot ends",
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
    name: "Earlies",
    wave: 3,
    summary:
      "42.0 by the first egg call. Main skips arrows, tags the 6s fighter with the blowpipe and claw specs it, melees the other fighters and specs the 30s fighter. 2a takes arrows and rangers, claw specs the 30s and 36s rangers. Heal 1-6-1, then 0-0-3 after the call change, without bumping runners. Red: main and 2a guess the 30.0 call (accurate, aggressive, defensive, controlled) at 30.0 and 30.6 and switch by the splats. Coll takes 4 reds, def drops good food 2n of hammer and by the trap, both shoot runners spawning at 30.0 and 36.0 from the west cannon; healer stays in render distance of the trap food. Green and blue: coll blocks a west 6s runner, main blocks a west 24s runner. Green: coll converts greens to reds by 18.0 and shoots at 36.0, main shrinks at 36.0. Blue: coll shoots a blue from the east cannon at 27.0; def drops 2 nw trap, 1 at (40,38), 2 Henke ms, blocks the 12s runner until 15.6, drops (40,38) again at 19.8, 1 ne trap, then 1 sw trap on the 2nd call after 31.8",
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
    name: "Solo 42s",
    wave: 4,
    summary: "Def no-log method, doesn't require coll to block w runners",
    scrollOrder: "AAHCD",
    seats: { "2nd attacker": { script: standInAttacker }, defender: { script: soloWaveFour } },
  },
  {
    name: "Cape 45s",
    wave: 5,
    summary: "6x OS. Main extends call to 39.0, def does mid start and combat-resets at 30. 2a blocks last w runner",
    scrollOrder: "AAHCD",
    seats: {
      "main attacker": { script: mainStallingWithCape },
      "2nd attacker": { script: attackerBlockingLastWest },
      collector: { script: collectorWaiting, params: { at: EAST_OF_TRAP } },
      defender: { script: capeWaveFive },
    },
  },
  {
    name: "1x 54s",
    wave: 5,
    summary:
      "1x OS. Def east start, dips 4e to lose 18s, grabs logs, waits N of cannon to block a west 2nd runner, fake multis at 36 if a runner died by 30 and the 4th did not move east, else multis at 42 or 48, then goes to the launcher. Multis at 54 for a late last runner. Heal 2-5-2(21)-3(30) // 0-0-0-0-7, last 24s food at 30.0, or 30.6 with good PID, or 0-0-0-1-6 if it misses",
    scrollOrder: "AAHCD",
    seats: {
      "2nd attacker": { script: standInAttacker },
      healer: { script: oneOverstockHealer },
      defender: { script: waveFiveOneOverstock },
    },
  },
  {
    name: "57s",
    wave: 6,
    summary:
      "3x OS. Def starts mid, hides from 36s and 42s healers. Coll grabs 1 or 2 red or green eggs by the trap, lures the 36s west of the east cannon and loads early. Heal 6-5-3(21)-4(27) // 0-0-0-0-spam-spam, 4 takes and no Stock-Up, then runs north so the path lands 1n of the 36s at 45.0, 9 foods with 3 egg damage or 10 without. Main helps with fighters, shrinks at 30 on a first red or green call, lures the 42s onto the healer and capes at 46.8. 2a focuses rangers, kills the 42 ranger from (26,40) and goes to the cannon. Everyone shoots during the cape",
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
    name: "60s",
    wave: 6,
    summary:
      "2x OS. Def starts east and lures 6s, dips 4e after Shir ms (Henke if 1st runner sw/ws), steps out to repair once heal is on (46,39) to block 42s, multikill at 54, or 57 if an earlier runner is late to the stack and the cannon can't shoot it. Attackers take arrows, both tag the 6s ranger first (in range a tick before the fighter), attack the moment spawns appear, and walk to (16,45) between bow shots. Main tags every fighter as it spawns and kills fighters (claw specs the 30s and 36s), 2a rangers (claw specs the 30s and 36s), both with the venator when its arrows can bounce, and both dark bow the 42s ranger from (26,37-38). Both then walk (38,36) to (46,36) while the main watches the 48s: the main hems a 48s on the healer via (45,38) to (45,40) at 50.4 and pins it if it bounces, else takes (46,38); the 2a always ends on (46,38). If the 42s ranger lives, the 2a waits on (36,31) to dark bow it again, then shoots from the east cannon. Coll takes first call eggs with the attackers, converts to red, loads east and shoots all but 2 reds, never near the 6s or 12s before 36, and shoots during a stall. Def multikills at 54 and calls \"shoot runner at 55.8\" in public chat when one runner strays and both shooters are at the cannon, and calls it for a runner the empty trap leaves. Main picks one stall at 58.8 if the wave won't end by 60: a cape if healers outlive a shrink, else a mind shield, commorb or shrink, then holds the wave end check with the note and tablet. Heal 3(18)-5-3-4 // 0-0-0-0-10-12 (4 at once on the 6s with tofu first, then straight to the 12s), destroys other food, 3x Take + Stock-Up, rps after the call change",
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
    name: "75s",
    wave: 9,
    summary:
      "2x OS + alch. Def hides from 18s healer, brings rps to horn of glory. Coll renders from east cannon. 2a multis if last runner w",
    scrollOrder: "AAHCD",
    seats: {
      "main attacker": { script: standInAttacker },
      collector: { script: collectorWaiting, params: { at: COLLECTOR_TILE } },
      "2nd attacker": { script: multiLastWestRunner },
      defender: { script: waveNineSeventyFive },
    },
  },
  {
    name: "Tordont reg",
    wave: 10,
    summary:
      "Reg variant of 2x Tordont. Main and 2a kill fighters and rangers from the far west, out of healer sight. Main lures the 48s to the cannon ramp at (21,31), where healers can't reach to spray, then stalls after the last spawn to dupe reds until about when the healers die. 2a cleans up leftover fighters and rangers, then runs to the cannon. Coll takes eggs west with the attackers, converts them to red after the 1st call, loads, and shoots spares at healers by the cannon. Def steps 1s after the trap food, runs west at 57.6 in render of the multikill, lures the 60s to the cannon (waits in its sight if it spawns late, unless a reserve follows the def, then coll lures it) and shoots. Heal 2 - 5(27) - 1 - 1 // 1(33) - 0 - 1(33) - 1 - 5 - 1 // 0/1 - 3 - 7, 14/14 restock after destroying the vial, steps off runner paths while waiting, and moves 2nd call food to bring out reserves the code misses. Last call feeds whichever healer would die last, chasing narnias",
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
    name: "Tordont dbl",
    wave: 10,
    summary: "2x OS. Runners require render to auto-multi. Def lures 54s healer",
    scrollOrder: "AAHCD",
    seats: { "2nd attacker": { script: standInAttacker }, defender: { script: tordontDoubleTen } },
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
