import {
  healerScript,
  tile,
  type HealerApi,
  type HealerView,
  type PoisonFood,
  type ScriptSteps,
  type Tile,
} from "ba-sim";
import {
  deathTick,
  destroyOtherFood,
  destroyVial,
  eachTick,
  feedAroundRunners,
  guessPoison,
  killLateHealers,
  playCode,
  poisonEstimate,
  poisonTracker,
  regenOn,
  typedTime,
  waitOffRunnerPaths,
  type CodePlay,
  type CodeStep,
} from "ba-sim/strats";
import { HEALER_DISPENSER } from "ba-sim/tiles";

const TICK = 0.6;
// the run up the east side to the 6s, which the collector brings down x=45 (recording)
const RUN_UP = tile(45, 37);
const TOWARD_THE_SIX = tile(43, 44);
// where the 12s and 48s come to the player (recording)
const HOLD = tile(45, 41);
// The tile north, for the 18s, and taken as the 54s spawns, so the player can spam it there without right clicks, then
// back (user)
const NORTH_SPOT = tile(45, 42);
const TWENTY_FOUR_SPOT = tile(43, 43);
// beside the cubby (42,31), where the 6s waits for its rp (user)
const BY_THE_CUBBY = tile(43, 32);
// the way back up from the dispenser, east of the cannon (recording)
const EAST_SIDE = tile(44, 30);
const END = 66.0;
const CALL_CHANGE = 30.0;
// spawn checks come every 6 seconds, and the code's reserves are out by 54.0 (user)
const SPAWN_CHECKS = 6.0;
const CODE_SPAWNS = [42.0, 48.0, 54.0];
const SIX = 1;
const TWENTY_FOUR = 4;
const FORTY_TWO = 5;
// before the main's cape on 56.4, so they can pick a later one (user)
const LATE_CALL_AT = 55.8;
const LATE_RESTOCK = 20;
// the healer player leaves the dispenser then after an on-time restock
const ON_TIME_RESTOCK = 39.0;
// the latest spawn a slow first call healer may hold the last reserve to (user)
const LATEST_SPAWN = 60.0;
// when the second call's foods start landing, after the restock
const RESTOCKED_BY = 39.0;
const RESCUE_BY = 48.0;
const MOST_RESCUE_FOODS = 6;

// The first call, 2(27) 6 6 1: the 6s's first food as it follows the collector, its rp on the cubby (42,31) before the
// call change, even if it may land on the change (user)
const FIRST_CALL: readonly CodeStep[] = [
  { healer: 1, foods: 1, from: 6.0, until: 11.4 },
  // a 12s that roams gets left then, so the player is ready for the 18s (recording)
  { healer: 2, foods: 6, from: 11.4, until: 18.0, hold: true, follow: true, meet: true },
  { healer: 3, foods: 6, from: 18.0, until: 24.0, hold: true, follow: true, meet: true, toHold: true },
  // the 24s comes to the player, wherever a roaming 12s or 18s took them (recording)
  { healer: 4, foods: 1, from: 24.0, until: 26.4, direct: true },
  // the code's last foods on a healer right by the player, which it can easily land (user)
  { owed: true, from: 24.6, until: 25.8, reach: 2, direct: true },
  // then at least 5 on the 12s and 18s, before the 6s's rp (user)
  { owed: true, from: 24.6, until: 29.4, reach: Infinity, minimum: 5, direct: true },
  { healer: 1, foods: 1, from: 24.6, until: CALL_CHANGE, hold: true, reach: 2, alone: true },
];

/**
 * The second call, 0 0 0 1 1-3 9 11, from the reserves' spawns: the 24s first on the way back up the east side, often
 * before the 42s, then 2 on the 42s, which dies mostly to reds, 9 on the 48s and 11 on the 54s, and food left goes on the
 * 42s (user). Runner bumps do little harm in this wave, so the chases go straight for the healers (user).
 */
function secondCall([first, second, last]: readonly number[], end: number): CodeStep[] {
  return [
    { healer: 4, foods: 1, from: 39.0, until: first! + 3.6, direct: true, toHold: true },
    { healer: 5, foods: 2, from: first!, until: second! - TICK, direct: true, toHold: true },
    { healer: 6, foods: 9, from: second! - TICK, until: last!, hold: true, toHold: true },
    { healer: 7, foods: 11, from: last!, until: end, hold: true, reach: 2, follow: true, toHold: true },
    { owed: true, from: last!, until: end, reach: Infinity, extra: true },
  ];
}

function fiftyFourOut(h: HealerApi, play: CodePlay): boolean {
  const last = h.game.healers.find(({ id, dying }) => id === 7 && !dying);
  return last !== undefined && last.foodsEaten < (play.foods.get(7) ?? 0);
}

// the tile to feed fresh healers from, by the time, and the 54s's tile while it's out and owed food
function holdSpot(h: HealerApi, play: CodePlay): Tile {
  const spots: [number, Tile][] = [
    [16.8, HOLD],
    [22.8, NORTH_SPOT],
    [24.6, TWENTY_FOUR_SPOT],
    [CALL_CHANGE, BY_THE_CUBBY],
    [42.0, EAST_SIDE],
  ];
  const early = spots.find(([until]) => h.time < until - TICK / 2)?.[1];
  return early ?? (fiftyFourOut(h, play) ? NORTH_SPOT : HOLD);
}

// takes 10 of the first call's food and stocks, a double overstock (recording)
function* doubleOverstock(h: HealerApi): ScriptSteps {
  const call = yield* h.hearCall();
  for (const time of [1.2, 2.4]) {
    yield* h.waitUntilTime(time);
    yield* h.takePoison(call);
  }
  yield* h.waitUntilTime(3.0);
  yield* h.stockPoison();
}

// destroys the vial on the way, then once the call changes all other food, and fills the inventory with the call (user)
function* restock(h: HealerApi): ScriptSteps {
  yield* h.send(h.clicks.walk(HEALER_DISPENSER));
  yield* destroyVial(h);
  const call = yield* h.hearCall();
  yield* destroyOtherFood(h);
  while (h.me.inventory.includes(null)) {
    yield* h.takePoison(call);
  }
  callLateRestock(h);
  yield* h.send(h.clicks.walk(EAST_SIDE));
}

/**
 * Types a rough end once a restock runs late, which rarely leaves a 66.0 (400 seeds: 58% by 66.0 leaving on 39.0, 27%
 * on 39.6, none later), so the main picks a longer cape for the reds (user). A late spawn's call already told them.
 */
function callLateRestock(h: HealerApi): void {
  const late = h.time - ON_TIME_RESTOCK;
  if (late < TICK / 2 || h.chatMessages.some(({ role, text }) => role === "healer" && text.endsWith("sp"))) {
    return;
  }
  h.chat(late < TICK * 1.5 ? "69+" : "72+");
}

/**
 * Rps the 6s with a guess at the new call when its rp landed on the call change or later, which is the wrong food then,
 * or never landed (user).
 */
function* rpSixAfterChange(h: HealerApi, firstCall: PoisonFood, rpOnTime: boolean): ScriptSteps {
  const six = h.game.healers.find(({ id, dying }) => id === SIX && !dying);
  if (rpOnTime || six === undefined) {
    return;
  }
  h.note("rp'd the 6s after the call change");
  yield* feedAroundRunners(h, SIX, 1, { food: guessPoison(h, firstCall), deadline: CALL_CHANGE + 6.0 });
}

// the healer's death by poison alone, from its health bar
function poisonDeath(h: HealerApi, play: CodePlay, healer: HealerView, fedOn: readonly number[] = []): number {
  return deathTick(poisonEstimate(healer), h.game.tick, (tick) => regenOn(healer, tick), fedOn);
}

// the spawn check on or after the time
function spawnCheckAfter(time: number): number {
  return Math.ceil(time / SPAWN_CHECKS - 1e-6) * SPAWN_CHECKS;
}

// the fewest second-call foods, landing from the restock on, that make poison kill the healer by the time
function foodsToDieBy(h: HealerApi, play: CodePlay, healer: HealerView, time: number): number | null {
  const from = Math.round(RESTOCKED_BY / TICK);
  for (let foods = 1; foods <= MOST_RESCUE_FOODS; foods++) {
    const fedOn = Array.from({ length: foods }, (_, i) => from + i);
    if (poisonDeath(h, play, healer, fedOn) * TICK <= time + TICK / 2) {
      return foods;
    }
  }
  return null;
}

/** The reserves' spawn times, and the foods for first call healers that would hold the last spawn past 54.0. */
interface Reserves {
  readonly spawns: number[];
  readonly rescues: CodeStep[];
}

// Each reserve comes on the first spawn check after a death, one a check, and none before the code's checks
function spawnsAfter(deaths: readonly number[]): number[] {
  const spawns: number[] = [];
  [...deaths]
    .sort((a, b) => a - b)
    .forEach((death, i) => {
      const previous = spawns.at(-1) ?? -Infinity;
      spawns.push(Math.max(spawnCheckAfter(death), previous + SPAWN_CHECKS, CODE_SPAWNS[i]!));
    });
  return spawns;
}

/**
 * Plans the reserves from the deaths of the 6s, 12s and 18s. With one reserve a check, the deaths in order have to come by
 * 48.0, 54.0 and 60.0 for the last reserve to be out by 60.0. A healer that misses its time gets the fewest foods that
 * make it, and the rest no more food, which is better saved for healers that need it (user). The 24s gets its second
 * food later, so it isn't counted.
 */
function planReserves(h: HealerApi, play: CodePlay): Reserves {
  const living = h.game.healers.filter(({ id, dying }) => id < TWENTY_FOUR && !dying);
  const deaths = new Map(living.map((healer) => [healer, poisonDeath(h, play, healer) * TICK]));
  const dead = CODE_SPAWNS.length - living.length;
  const rescues: CodeStep[] = [];
  [...deaths.keys()]
    .sort((a, b) => deaths.get(a)! - deaths.get(b)!)
    .forEach((healer, i) => {
      const by = LATEST_SPAWN - SPAWN_CHECKS * (CODE_SPAWNS.length - 1 - dead - i);
      const foods = spawnCheckAfter(deaths.get(healer)!) > by + TICK / 2 ? foodsToDieBy(h, play, healer, by) : null;
      if (foods !== null) {
        rescues.push({ healer: healer.id, foods, from: CALL_CHANGE, until: RESCUE_BY, direct: true });
        deaths.set(healer, by);
      }
    });
  return { spawns: spawnsAfter([...Array<number>(dead).fill(0), ...deaths.values()]), rescues };
}

/**
 * Types the earliest end the healers' poison and the code's food allow, e.g. "69+", once it's past 66.0, so the main
 * picks a longer cape (user). The 42s isn't counted, since reds kill it. An earlier call already told them.
 */
function callIfLate(h: HealerApi, play: CodePlay): void {
  if (h.chatMessages.some(({ role, text }) => role === "healer" && (text.endsWith("sp") || text.endsWith("+")))) {
    return;
  }
  const now = h.game.tick;
  const deaths = h.game.healers
    .filter(({ id, dying }) => id !== FORTY_TWO && !dying)
    .map((healer) => {
      const owed = Math.max(0, (play.foods.get(healer.id) ?? 0) - healer.foodsEaten);
      return poisonDeath(
        h,
        play,
        healer,
        Array.from({ length: owed }, (_, i) => now + 1 + i),
      );
    });
  const end = Math.max(now, ...deaths);
  if (end * TICK > END + TICK / 2) {
    h.chat(`${typedTime(end)}+`);
  }
}

function* playWave(h: HealerApi, play: CodePlay): ScriptSteps {
  const firstCall = yield* h.hearCall();
  let rpOnTime = false;
  const watchRp = () => {
    const six = h.game.healers.find(({ id }) => id === SIX);
    rpOnTime ||= h.time < CALL_CHANGE + TICK / 2 && (six?.foodsEaten ?? 0) >= 2;
  };
  yield* eachTick(watchRp, playCode(h, play, FIRST_CALL));
  if (rpOnTime) {
    // on the way to restock before the call changes
    yield* h.send(h.clicks.walk(HEALER_DISPENSER));
  }
  yield* h.waitUntilTime(CALL_CHANGE);
  watchRp();
  yield* rpSixAfterChange(h, firstCall as PoisonFood, rpOnTime);
  const { spawns, rescues } = planReserves(h, play);
  const last = spawns.at(-1)!;
  if (last > CODE_SPAWNS.at(-1)!) {
    // the main capes on the last spawn instead (user)
    h.chat(`${typedTime(Math.round(last / TICK))}sp`);
  }
  yield* restock(h);
  let judged = false;
  const judge = () => {
    if (!judged && h.time >= LATE_CALL_AT - TICK / 2) {
      judged = true;
      callIfLate(h, play);
    }
  };
  const steps = [...rescues, ...secondCall(spawns, Math.max(END, last + 12.0))];
  yield* eachTick(judge, playCode(h, play, steps));
  // a late wave's next call needs a restock of its food
  yield* killLateHealers(h, LATE_RESTOCK);
}

/**
 * The healer's half of W7 X, with the code 2(27) 6 6 1 // 0 0 0 1 1-3 9 11. Double overstocks at the start and fully
 * restocks the second call's food, which leaves food over for the 42s.
 */
export default healerScript({
  id: "w7-x-healer",
  name: "W7 X healer",
  role: "healer",
  waves: [7],
  *run(h) {
    h.keepCalling();
    yield* h.send(h.clicks.walk(HEALER_DISPENSER));
    yield* doubleOverstock(h);
    yield* h.send(h.clicks.walk(RUN_UP));
    yield* h.waitUntilTime(7.8);
    yield* h.send(h.clicks.walk(TOWARD_THE_SIX));
    const play: CodePlay = {
      foods: new Map(),
      end: Math.round(END / TICK),
      tracker: poisonTracker(),
      hold: () => holdSpot(h, play),
    };
    const count = () => play.tracker.update(h.game.tick, h.game.healers);
    yield* eachTick(count, playWave(h, play));
    yield* waitOffRunnerPaths(h, () => h.game.runnersLeft === 0);
  },
});
