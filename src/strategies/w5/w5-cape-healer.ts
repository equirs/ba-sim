import { healerScript, tile, type HealerApi, type ScriptSteps, type Tile } from "ba-sim";
import { chebyshev, letLand, sameTile, waveTick, eachTick, typedTime } from "ba-sim/utils/basics";
import { lastTypedTime } from "ba-sim/utils/calls";
import {
  finishHealers,
  lastHealerDeathTick,
  playCode,
  stockFirstCall,
  type CodePlay,
  type CodeStep,
  meetSix,
  standBy,
} from "ba-sim/utils/healer";
import { waitOffRunnerPaths } from "ba-sim/utils/movement";
import { followsMe, poisonTracker, expectFood } from "ba-sim/utils/penance";
import { SPAWN_MEET } from "ba-sim/tiles";
import { W5_CAPE_FOODS } from "ba-sim/presets";
const TWELVE_SECOND = 2;
const FORTY_FIVE_END = 45.0;
const EASY_END = 48.0;

/**
 * Main's herblore cape holds the first call until 39.0.
 * 45 code: 3-7-4-6-8, or 8-2-4-6-8 if the 12s is on you (swaps the 6s and 12s foods). 48 code, easier: 2-7-3-3-7, then
 * 2 on the 24s in second call. Make up any missed foods at the next catch-up.
 * Type when healers will end, once the cape is over or your food is used up (45 code).
 */
export default healerScript({
  id: "w5-cape-healer",
  name: "Cape healer",
  role: "healer",
  waves: [5],
  formats: ["DuoAtt"],
  codes: [
    // 6s's first food lands from 12.6 in both codes, since you stock for longer
    { text: "W5 4x (30)\n2(22.2) 7 3(24) 3 7\n0 0 0 2 0", end: EASY_END, latePoison: [1] },
    // a 12s on you sprays within a few seconds of spawning
    {
      text: "W5 alch 6x (30)\n3 7 4 6 8",
      end: FORTY_FIVE_END,
      latePoison: [1],
      toggle: "fortyFive",
      swaps: [{ text: "W5 alch 6x (30)\n8 2 4 6 8", sprayedBy: TWELVE_SECOND, before: 18.0 }],
    },
  ],
  params: { fortyFive: { kind: "toggle", label: "45 code", default: false } },
  *run(h, { fortyFive }) {
    expectFood(h, W5_CAPE_FOODS);
    h.keepCalling();
    // 45 code fills your inventory with 28 of the call
    yield* fortyFive ? stockFirstCall(h, 6, { stock: false, alch: true }) : stockFirstCall(h, 4);
    const end = waveTick(fortyFive ? FORTY_FIVE_END : EASY_END);
    const play: CodePlay = { foods: new Map(), endTick: end, tracker: poisonTracker(), hold: () => holdSpot(h) };
    const count = () => play.tracker.update(h.game.tick, h.game.healers);
    yield* eachTick(count, fortyFive ? playFortyFive(h, play) : playFortyEight(h, play));
    // standing between a runner and trap food holds it off, don't get in the way
    yield* waitOffRunnerPaths(h, () => h.game.runnersLeft === 0);
    // e.g. a 30s that spawned after the cape because of the spawn cap
    yield* finishHealers(h);
  },
});

// feed from here if a healer is on the meet tile, so they don't stack and need right clicks
const HOLD_SOUTH = tile(45, 42);

// use the south tile while a healer is on the meet tile, or just stepped off it for you
function holdSpot(h: HealerApi): Tile {
  const onSouth = sameTile(h.me.position, HOLD_SOUTH);
  const taken = h.game.healers.some(
    ({ position, dying }) => !dying && chebyshev(position, HOLD_SOUTH) <= (onSouth ? 1 : 0),
  );
  return taken ? HOLD_SOUTH : SPAWN_MEET;
}

// latest click for the 6s's first food, if you miss it the code's first 6s step catches up
const FIRST_SIX_FOOD_BY = 13.2;
const CAPE_END = 39.0;
// latest times to leave for the 24s and 30s, first foods must land early to keep their poison timers
const TO_TWENTY_FOUR = 23.4;
const TO_THIRTY = 29.4;
// how far to go for an rp, they come back to a player after tagging a runner
const REACH = 4;
// 45 code (3-7-4-6-8), starting with the 6s's and 12s's first foods. steps can run past the next one's start, which
// then waits
const FIRST_FOODS: readonly CodeStep[] = [
  { healer: 1, foods: 1, from: 11.4, until: 13.2 },
  { healer: TWELVE_SECOND, foods: 1, from: 13.2, until: 13.8 },
];
// 6 more on the 12s, 1 on the 6s before the 18s
const NO_SWAP: readonly CodeStep[] = [
  { healer: 2, foods: 6, from: 13.8, until: 18.6 },
  { healer: 1, foods: 1, from: 18.0, until: 18.6 },
  { healer: 3, foods: 4, from: 18.0, until: 22.8 },
  { healer: 1, foods: 1, from: 22.2, until: TO_TWENTY_FOUR },
  { owed: true, from: 22.2, until: TO_TWENTY_FOUR, toHold: true },
  { healer: 4, foods: 6, from: 24.0, until: TO_THIRTY, hold: true, meet: true },
  { owed: true, from: 24.0, until: TO_THIRTY, toHold: true },
  { healer: 5, foods: 8, from: 30.0, until: CAPE_END, hold: true, meet: true },
  { owed: true, from: 30.0, until: CAPE_END, reach: Infinity, extra: true },
];
// 8-2-4-6-8 if the 12s is on you: 7 more on the 6s, 4 on the 18s, then rp the 12s
const SWAP: readonly CodeStep[] = [
  { healer: 1, foods: 7, from: 13.8, until: 19.2 },
  { healer: 3, foods: 4, from: 18.0, until: 22.8 },
  // 12s's rp can land any time before 39.0, only go for it if it's close. it comes back after tagging a runner
  { healer: 2, foods: 1, from: 18.0, until: TO_TWENTY_FOUR, hold: true, reach: REACH },
  { owed: true, from: 21.6, until: TO_TWENTY_FOUR, toHold: true },
  { healer: 4, foods: 6, from: 24.0, until: TO_THIRTY, hold: true, meet: true },
  { owed: true, from: 24.0, until: TO_THIRTY, toHold: true },
  { healer: 5, foods: 8, from: 30.0, until: CAPE_END, hold: true, meet: true },
  { owed: true, from: 30.0, until: CAPE_END, reach: Infinity, extra: true },
];

function* playFortyFive(h: HealerApi, play: CodePlay): ScriptSteps {
  yield* meetSix(h, FIRST_SIX_FOOD_BY);
  let swap = false;
  yield* eachTick(() => (swap ||= twelveOnMe(h)), playCode(h, play, FIRST_FOODS));
  if (swap) {
    h.note("the 12s is on the healer, so the 6s gets its foods");
  }
  const callEnd = callFortyFiveEnd(h, play);
  yield* eachTick(callEnd, playCode(h, play, swap ? SWAP : NO_SWAP));
  yield* eachTick(callEnd, h.waitUntilTime(CAPE_END));
  // a food you stepped up for still counts as the call changes, so see it land first
  yield* letLand(h);
  callEnd(true);
}

// 12s is still on you, stops once it sprays
function twelveOnMe(h: HealerApi): boolean {
  const twelve = h.game.healer(TWELVE_SECOND);
  return twelve !== undefined && followsMe(h, twelve);
}

// 2a calls this if the last runner was blocked or e, main forces the check to it with Nuff's
const BLOCKED_END = 46.2;

// 45 code: type the end once your food is used up or the cape is over. No need if healers die by the 2a's "46.2", main
// already forces that.
function callFortyFiveEnd(h: HealerApi, play: CodePlay): (force?: boolean) => void {
  let called = false;
  return (force = false) => {
    const outOfFood = !h.me.inventory.some((item) => item?.startsWith("poisoned-"));
    if (called || !(force || outOfFood) || h.game.healersOut < h.game.healersTotal) {
      return;
    }
    called = true;
    const end = lastHealerDeathTick(h, play, []);
    if (lastTypedTime(h, "attacker") !== BLOCKED_END || end > waveTick(BLOCKED_END)) {
      h.chat(typedTime(end));
    }
  };
}

const TWENTY_FOUR_SECOND = 4;
// 48 code (2-7-3-3-7 // 0-0-0-2-0): 6s's rp after the 18s's first 2, 18s's rp at 24
const EASY_FIRST_CALL: readonly CodeStep[] = [
  { healer: 1, foods: 1, from: 11.4, until: 13.2 },
  { healer: 2, foods: 7, from: 13.2, until: 19.2 },
  { healer: 3, foods: 2, from: 18.0, until: 21.6, hold: true, meet: true },
  { healer: 1, foods: 1, from: 21.6, until: 23.4 },
  { owed: true, from: 21.6, until: 23.4 },
  // 18s's rp clicked at 23.4 lands at 24.0, the earliest that still makes 48.0, and leaves time to block the 24s
  { healer: 3, foods: 1, from: 23.4, until: 24.0, reach: REACH, toHold: true },
  // if the 12s doesn't have 7 foods by now it lives past the 30.0 check, which delays the 30s until after the cape
  { healer: 4, foods: 3, from: 24.0, until: TO_THIRTY, hold: true, meet: true, alsoFeeds: { healer: 2, reach: 3 } },
  { owed: true, from: 24.0, until: TO_THIRTY, toHold: true },
  { healer: 5, foods: 7, from: 30.0, until: CAPE_END, hold: true, meet: true },
  { owed: true, from: 30.0, until: CAPE_END, reach: Infinity, extra: true },
];
const EASY_SECOND_CALL: readonly CodeStep[] = [
  { healer: 4, foods: 1, from: 41.4, until: 44.4 },
  { healer: 4, foods: 1, from: 44.4, until: Infinity },
];

function* playFortyEight(h: HealerApi, play: CodePlay): ScriptSteps {
  yield* meetSix(h, FIRST_SIX_FOOD_BY);
  yield* playCode(h, play, EASY_FIRST_CALL);
  yield* standBy(h, TWENTY_FOUR_SECOND, () => h.game.tick >= waveTick(CAPE_END));
  callWaveEnd(h, play, EASY_SECOND_CALL);
  yield* playCode(h, play, EASY_SECOND_CALL);
}

// type when healers will end so main can force a check past 45.0
function callWaveEnd(h: HealerApi, play: CodePlay, steps: readonly CodeStep[]): void {
  if (h.game.healersOut === h.game.healersTotal) {
    h.chat(typedTime(lastHealerDeathTick(h, play, steps)));
  }
}
