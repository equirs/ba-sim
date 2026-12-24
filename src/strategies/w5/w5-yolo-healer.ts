import { healerScript, tile, type HealerApi, type PoisonFood, type ScriptSteps } from "ba-sim";
import { waveTick, eachTick, letLand, typedTime } from "ba-sim/utils/basics";
import { waitForNewCall } from "ba-sim/utils/calls";
import { redsWillKill } from "ba-sim/utils/cannon";
import {
  destroyAllFood,
  finishHealers,
  lastHealerDeath,
  meetSix,
  playCode,
  restockStep,
  type CodePlay,
  type CodeStep,
} from "ba-sim/utils/healer";
import { waitOffRunnerPaths } from "ba-sim/utils/movement";
import { poisonTracker } from "ba-sim/utils/penance";
import { BAD_YOLO_END, callBadYolo, GOOD_YOLO_END } from "ba-sim/presets";
import { HEALER_DISPENSER, SPAWN_MEET } from "ba-sim/tiles";

const TOFU: PoisonFood = "poisoned-tofu";
const WORMS: PoisonFood = "poisoned-worms";
// a click on the tick the first take lands is lost
const SECOND_TAKE = 2.4;
// the latest click for the 6s's first food, after which the 12s comes first
const FIRST_SIX_FOOD_BY = 13.2;
const TO_TWENTY_FOUR = 23.4;
// the first call's last food, before the call changes at 30.6
const FIRST_CALL_OVER = 30.0;
// on the lane east of the cannon, where the defender brings the 36s after a bad yolo
const EAST_OF_CANNON = tile(43, 31);

const FIRST_CALL: readonly CodeStep[] = [
  { healer: 1, foods: 1, from: 10.8, until: FIRST_SIX_FOOD_BY },
  { healer: 2, foods: 5, from: 13.2, until: 18.6, toHold: true },
  { healer: 3, foods: 4, from: 18.0, until: 22.2, hold: true, meet: true },
  // the 6s's rp only counts from 22.2, before or after the 24s spawns
  { healer: 1, foods: 1, from: 21.6, until: TO_TWENTY_FOUR, reach: 6 },
  { owed: true, from: 21.6, until: TO_TWENTY_FOUR, toHold: true },
  { healer: 4, foods: 4, from: 24.0, until: FIRST_CALL_OVER, hold: true, meet: true, follow: true },
  { owed: true, from: 24.0, until: FIRST_CALL_OVER, reach: Infinity },
];
const GOOD_SECOND_CALL: readonly CodeStep[] = [
  { healer: 4, foods: 1, from: 31.2, until: 34.2 },
  { owed: true, from: 31.2, until: 34.2, toHold: true },
  { healer: 5, foods: 9, from: 34.8, until: 48.0, hold: true, meet: true, follow: true },
  { owed: true, from: 36.0, until: GOOD_YOLO_END, reach: Infinity, extra: true },
];
const BAD_SECOND_CALL: readonly CodeStep[] = [
  { healer: 5, foods: 12, from: 36.0, until: BAD_YOLO_END, direct: true },
  { owed: true, from: 36.0, until: BAD_YOLO_END, reach: Infinity, extra: true },
];

/**
 * Takes tofu twice before hearing the call, then fills up to 15 of the call and 10 of one other food. Returns the call.
 */
function* stockTwoFoods(h: HealerApi): ScriptSteps<PoisonFood> {
  yield* h.send(h.clicks.takePoison(TOFU));
  yield* h.waitUntilTime(SECOND_TAKE);
  const call = yield* h.hearCall();
  const rest = call === TOFU ? [TOFU, WORMS, WORMS] : [call, call, call];
  for (const food of [TOFU, ...rest]) {
    yield* h.send(h.clicks.takePoison(food));
  }
  return call;
}

// runs down the east side toward the dispenser, which saves the time on a bad yolo, until the call changes
function* runForRestock(h: HealerApi, firstCall: PoisonFood): ScriptSteps {
  while (h.heard === null || h.heard === firstCall) {
    yield* letLand(h);
    yield* h.send(h.clicks.walk(restockStep(h)));
  }
}

function* restock(h: HealerApi, call: PoisonFood): ScriptSteps {
  yield* h.send(h.clicks.walk(HEALER_DISPENSER));
  yield* destroyAllFood(h);
  yield* h.takePoison(call);
  yield* h.stockPoison();
}

// Types the healers' end when it's later than the yolo's, which the main then forces the check to. Healers the reds
// will kill are left out, since poison alone would call them late.
function callLateEnd(h: HealerApi, play: CodePlay): void {
  const outlasted = h.game.healers.every((healer) => healer.dying || redsWillKill(h, healer));
  const end = lastHealerDeath(h, play, []);
  if (h.game.healersOut === h.game.healersTotal && !outlasted && end > play.end) {
    h.chat(typedTime(end));
  }
}

/**
 * The healer's half of W5 Yolo, with the code 2(22.2)-5-4-4 // 0-0-0-1-9. Stocks 15 of the first call and 10 of one other
 * food, hoping it's the second call. If it isn't, calls "bad", destroys it, takes the call once, stocks up and meets the
 * 36s east of the cannon. Types the healers' end if it comes after 48.0, or after 51.0 on a bad yolo.
 */
export default healerScript({
  id: "w5-yolo-healer",
  name: "Yolo healer",
  role: "healer",
  waves: [5],
  formats: ["DuoAtt"],
  codes: [
    {
      text: "W5 5x (36)\n2(22.2) 5 4 4\n0 0 0 1 9",
      end: GOOD_YOLO_END,
      // 5 takes from the dispenser make the 6s's first food late
      latePoison: [1],
      swaps: [
        { text: "W5 5x (36)\n2(22.2) 5 4 4\n1x left click restock\n0 0 0 0 spam", chat: ["bad"], end: BAD_YOLO_END },
      ],
    },
  ],
  *run(h) {
    h.keepCalling();
    const firstCall = yield* stockTwoFoods(h);
    let hold = SPAWN_MEET;
    const tracker = poisonTracker();
    const foods = new Map<number, number>();
    const good: CodePlay = { foods, end: waveTick(GOOD_YOLO_END), tracker, hold: () => hold };
    const count = () => tracker.update(h.game.tick, h.game.healers);
    function* play(): ScriptSteps {
      yield* meetSix(h, FIRST_SIX_FOOD_BY);
      yield* h.send(h.clicks.walk(SPAWN_MEET));
      yield* playCode(h, good, FIRST_CALL);
      yield* runForRestock(h, firstCall);
      const call = yield* waitForNewCall(h, firstCall);
      if (h.me.count(call) > 0) {
        yield* playCode(h, good, GOOD_SECOND_CALL);
        callLateEnd(h, good);
        return;
      }
      callBadYolo(h);
      yield* restock(h, call);
      hold = EAST_OF_CANNON;
      const bad = { ...good, end: waveTick(BAD_YOLO_END) };
      yield* playCode(h, bad, BAD_SECOND_CALL);
      callLateEnd(h, bad);
    }
    yield* eachTick(count, play());
    yield* waitOffRunnerPaths(h, () => h.game.runnersLeft === 0 || h.game.tick >= waveTick(BAD_YOLO_END));
    yield* finishHealers(h);
  },
});
