import { healerScript, tile, type HealerApi, type ScriptSteps, type Tile } from "ba-sim";
import { chebyshev, sameTile, waveTick, eachTick, typedTime } from "ba-sim/utils/basics";
import { lastTypedTime } from "ba-sim/utils/calls";
import {
  finishHealers,
  lastHealerDeath,
  playCode,
  stockFirstCall,
  type CodePlay,
  type CodeStep,
  meetSix,
  standBy,
} from "ba-sim/utils/healer";
import { waitOffRunnerPaths } from "ba-sim/utils/movement";
import { followsMe, poisonTracker } from "ba-sim/utils/penance";
import { HEALER_DISPENSER } from "ba-sim/tiles";

// the latest click for the 6s's first food, after which the code's first 6s step catches up one that missed
const FIRST_SIX_FOOD_BY = 13.2;
// the tile to feed fresh healers from, unless a healer stands on the one south, which the player then takes so they
// don't stack up and need right clicks
const HOLD = tile(45, 41);
const HOLD_SOUTH = tile(45, 42);
// the main's herblore cape holds the first call until then
const CAPE_END = 39.0;
const TWELVE_SECOND = 2;
const TWENTY_FOUR_SECOND = 4;
const FORTY_FIVE_END = 45.0;
const EASY_END = 48.0;
// the 2a's call for a last runner blocked or gone east, which the main forces the check to with Nuff's certificate
const BLOCKED_END = 46.2;
// the latest times to leave for the 24s and 30s spawns, whose first foods keep their spawns' poison timers
const TO_TWENTY_FOUR = 23.4;
const TO_THIRTY = 29.4;

// how far the player goes after a healer for an rp, which comes back to a player once it tags a runner
const REACH = 4;

// The 45 code, 3-7-4-6-8, starts with the 6s's first food and the 12s's. Each step can end past the next one's start,
// which waits.
const FIRST_FOODS: readonly CodeStep[] = [
  { healer: 1, foods: 1, from: 11.4, until: 13.2 },
  { healer: TWELVE_SECOND, foods: 1, from: 13.2, until: 13.8 },
];
// then 6 more on the 12s, and one on the 6s before the 18s's poison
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
// 8-2-4-6-8 when the 12s is on the healer: 7 more on the 6s, 4 on the 18s, then the 12s's rp
const SWAP: readonly CodeStep[] = [
  { healer: 1, foods: 7, from: 13.8, until: 19.2 },
  { healer: 3, foods: 4, from: 18.0, until: 22.8 },
  // the 12s's rp lands any time before 39.0, so the player only goes after it nearby, as it relures onto a player after
  // tagging a runner
  { healer: 2, foods: 1, from: 18.0, until: TO_TWENTY_FOUR, hold: true, reach: REACH },
  { owed: true, from: 21.6, until: TO_TWENTY_FOUR, toHold: true },
  { healer: 4, foods: 6, from: 24.0, until: TO_THIRTY, hold: true, meet: true },
  { owed: true, from: 24.0, until: TO_THIRTY, toHold: true },
  { healer: 5, foods: 8, from: 30.0, until: CAPE_END, hold: true, meet: true },
  { owed: true, from: 30.0, until: CAPE_END, reach: Infinity, extra: true },
];
// The 48 code, 2-7-3-3-7 // 0-0-0-2-0: the 6s's rp after the 18s's first 2, and the 18s's rp at 24
const EASY_FIRST_CALL: readonly CodeStep[] = [
  { healer: 1, foods: 1, from: 11.4, until: 13.2 },
  { healer: 2, foods: 7, from: 13.2, until: 19.2 },
  { healer: 3, foods: 2, from: 18.0, until: 21.6, hold: true, meet: true },
  { healer: 1, foods: 1, from: 21.6, until: 23.4 },
  { owed: true, from: 21.6, until: 23.4 },
  // the 18s's rp clicked at 23.4 lands at 24.0, the first tick it still brings a 48.0, which leaves time to block the
  // 24s
  { healer: 3, foods: 1, from: 23.4, until: 24.0, reach: REACH, toHold: true },
  // a 12s short of its 7 foods by now lives past the 30.0 check, which holds the 30s back until the cape ends
  { healer: 4, foods: 3, from: 24.0, until: TO_THIRTY, hold: true, meet: true, alsoFeeds: { healer: 2, reach: 3 } },
  { owed: true, from: 24.0, until: TO_THIRTY, toHold: true },
  { healer: 5, foods: 7, from: 30.0, until: CAPE_END, hold: true, meet: true },
  { owed: true, from: 30.0, until: CAPE_END, reach: Infinity, extra: true },
];
const EASY_SECOND_CALL: readonly CodeStep[] = [
  { healer: 4, foods: 1, from: 41.4, until: 44.4 },
  { healer: 4, foods: 1, from: 44.4, until: Infinity },
];

// the south tile while a healer stands on it, or just stepped off it for the player
function holdSpot(h: HealerApi): Tile {
  const onSouth = sameTile(h.me.position, HOLD_SOUTH);
  const taken = h.game.healers.some(
    ({ position, dying }) => !dying && chebyshev(position, HOLD_SOUTH) <= (onSouth ? 1 : 0),
  );
  return taken ? HOLD_SOUTH : HOLD;
}

// whether the 12s targets the healer player, which it stops doing once it sprays them
function twelveOnMe(h: HealerApi): boolean {
  const twelve = h.game.healer(TWELVE_SECOND);
  return twelve !== undefined && followsMe(h, twelve);
}

// The wave end the healers allow, typed so the main can force a check past 45.0
function callWaveEnd(h: HealerApi, play: CodePlay, steps: readonly CodeStep[]): void {
  if (h.game.healersOut === h.game.healersTotal) {
    h.chat(typedTime(lastHealerDeath(h, play, steps)));
  }
}

// The 45 code's end, typed once the player's food is used up, or when the cape ends. Healers dying by the 2a's "46.2"
// need no call, since the main already forces that check.
function callFortyFiveEnd(h: HealerApi, play: CodePlay): (force?: boolean) => void {
  let called = false;
  return (force = false) => {
    const outOfFood = !h.me.inventory.some((item) => item?.startsWith("poisoned-"));
    if (called || !(force || outOfFood) || h.game.healersOut < h.game.healersTotal) {
      return;
    }
    called = true;
    const end = lastHealerDeath(h, play, []);
    if (lastTypedTime(h, "attacker") !== BLOCKED_END || end > waveTick(BLOCKED_END)) {
      h.chat(typedTime(end));
    }
  };
}

// takes 30 of the first call's food after alching the horn, which fills the inventory with 28
function* stockForFortyFive(h: HealerApi): ScriptSteps {
  yield* h.waitUntilTime(0.6);
  yield* h.alchHorn();
  yield* stockFirstCall(h, 6, { stock: false });
}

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
  callEnd(true);
}

function* playFortyEight(h: HealerApi, play: CodePlay): ScriptSteps {
  yield* meetSix(h, FIRST_SIX_FOOD_BY);
  yield* playCode(h, play, EASY_FIRST_CALL);
  yield* standBy(h, TWENTY_FOUR_SECOND, () => h.game.tick >= waveTick(CAPE_END));
  callWaveEnd(h, play, EASY_SECOND_CALL);
  yield* playCode(h, play, EASY_SECOND_CALL);
}

/**
 * Plays the healer's half of the wave 5 cape, where the main's herblore cape holds the first call until 39.0. The 45
 * code feeds 3-7-4-6-8 of the first call, or swaps the 6s's and 12s's foods to 8-2-4-6-8 when the 12s is on the healer.
 * The 48 code is easier: 2-7-3-3-7, then 2 of the second call on the 24s. Foods a healer misses come at the next catch-up.
 * Types the healers' end time in friends chat once the cape ends, or for the 45 code once the player's food is used up.
 */
export default healerScript({
  id: "w5-cape-healer",
  name: "Cape healer",
  role: "healer",
  waves: [5],
  formats: ["DuoAtt"],
  codes: [
    // the 6s's first food lands from 12.6 in both codes, since the healer stocks for longer
    { text: "W5 4x (30)\n2(22.2) 7 3(24) 3 7\n0 0 0 2 0", end: EASY_END, latePoison: [1] },
    // the 12s on the healer sprays them within a few seconds of spawning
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
    h.keepCalling();
    // the healer heads for the dispenser at once and calls on the way
    yield* h.send(h.clicks.walk(HEALER_DISPENSER));
    yield* fortyFive ? stockForFortyFive(h) : stockFirstCall(h, 4);
    const end = waveTick(fortyFive ? FORTY_FIVE_END : EASY_END);
    const play: CodePlay = { foods: new Map(), end, tracker: poisonTracker(), hold: () => holdSpot(h) };
    const count = () => play.tracker.update(h.game.tick, h.game.healers);
    yield* eachTick(count, fortyFive ? playFortyFive(h, play) : playFortyEight(h, play));
    // a healer left standing between a runner and the trap food holds it off the food
    yield* waitOffRunnerPaths(h, () => h.game.runnersLeft === 0);
    // e.g. a 30s held past the cape's end by the spawn cap
    yield* finishHealers(h);
  },
});
