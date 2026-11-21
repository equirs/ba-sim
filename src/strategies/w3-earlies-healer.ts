import { healerScript, sameTile, tile, type HealerApi, type Tile } from "ba-sim";
import {
  deathAfter,
  feedAroundRunners,
  guessPoison,
  type RunnerGuard,
  waitForChattedEgg,
  walkOffRunnerPaths,
} from "ba-sim/strats";

// the user's recorded spots: the 6s healer's path, then the 12s's, then near the runner cave, which keeps the red
// trap food 2 west of the hammer within render distance of runners
const BY_TRAP = tile(46, 37);
const SIXES_PATH = tile(44, 41);
const TWELVES_PATH = tile(42, 43);
const WAIT_FOR_RESERVE = tile(41, 44);
const BY_CAVE = tile(40, 46);
const CALL_CHANGE = 30.0;
const TICK = 0.6;
const WAVE_END = Math.round(42.0 / TICK);
const CANNON_KILLS_FROM = 30.0;
const LAST_RUNNER = 4;

// foods per healer by spawn order, before and after the call change
const FIRST_CALL = [1, 6, 1];
const SECOND_CALL = [0, 0, 3];
// enough foods to keep feeding a healer until it dies
const UNTIL_DEAD = 99;

/**
 * Feeds 1-6-1 (1-6-2 on tofu or worms), then 0-0-3 (0-0-2) after the call change, from the user's recorded spots.
 * Never bumps a runner: feeds and walks hold while the next steps would block one.
 */
export default healerScript({
  id: "w3-earlies-healer",
  name: "W3 earlies healer",
  role: "healer",
  waves: [3],
  *run(h) {
    h.keepCalling();
    yield* h.stockPoison();
    // the first egg and poison calls set the strat, and the calls change at 30.6
    const guard = guardFor(yield* waitForChattedEgg(h));
    const firstCall = yield* h.hearCall();
    // the dispenser stocks 9 tofu, 9 worms and 8 meat, so tofu and worms leave a spare for the 24s healer (user)
    const spare = Math.max(0, h.me.count(firstCall) - FIRST_CALL.reduce((sum, foods) => sum + foods, 0));
    const feed = (healerId: number, foods: number, deadline: number) =>
      feedAroundRunners(h, healerId, foods, { deadline, ...guard });
    const walkUntil = (to: Tile, seconds: number) =>
      walkOffRunnerPaths(h, to, Math.max(0, Math.round((seconds - h.time) / TICK)), guard);
    yield* h.waitUntilTime(2.4);
    yield* walkUntil(BY_TRAP, 6.6);
    yield* h.waitUntilTime(6.6);
    yield* walkUntil(SIXES_PATH, 8.4);
    yield* h.waitUntilTime(8.4);
    yield* feed(1, FIRST_CALL[0]!, CALL_CHANGE);
    yield* walkUntil(TWELVES_PATH, 12.0);
    yield* h.waitUntilTime(12.0);
    const fed = yield* feed(2, 1, CALL_CHANGE);
    // a 12s healer on the defender is fed from north of the cave, off an east runner's path (user)
    if (guard.wary === true && targetsDefender(h, 2)) {
      yield* walkOffRunnerPaths(h, BY_CAVE, undefined, guard);
    }
    yield* feed(2, FIRST_CALL[1]! - fed, CALL_CHANGE);
    yield* walkUntil(WAIT_FOR_RESERVE, 20.4);
    yield* h.waitUntilTime(20.4);
    yield* walkOffRunnerPaths(h, BY_CAVE, undefined, guard);
    const thirdFed = yield* feed(3, FIRST_CALL[2]! + spare, CALL_CHANGE);
    const secondCall = [...SECOND_CALL];
    secondCall[2] = Math.max(0, secondCall[2]! - Math.max(0, thirdFed - FIRST_CALL[2]!));
    // the heard call blanks when the call changes
    yield* h.waitUntil(() => h.heard !== firstCall, Infinity);
    // blue's lures are eaten by now, so wariness only slows the chase. The food is a guess until the defender calls
    const lateGuard = { ...guard, wary: false, food: guessPoison(h, firstCall) };
    for (const [i, foods] of secondCall.entries()) {
      // a healer that spawned at the call change missed its first call food, so it's fed until it dies (user)
      const late = (h.game.healers.find(({ id }) => id === i + 1)?.spawnedOn ?? 0) >= Math.round(CALL_CHANGE / TICK);
      if (foods > 0 || late) {
        yield* feedAroundRunners(h, i + 1, late ? UNTIL_DEAD : foods, lateGuard);
      }
    }
    for (const { id } of h.game.healers) {
      while (outlivesWaveEnd(h, id)) {
        yield* feedAroundRunners(h, id, 1, lateGuard);
      }
    }
    yield* walkOffRunnerPaths(h, BY_CAVE, undefined, lateGuard);
  },
});

// the runners the healer keeps out of the way of: blue lures runners past its spots, so it keeps out of standing
// runners' way too; red's cannon kills the 30s and 36s runners at spawn, so their way doesn't matter, nor the 4th
// runner's in green and blue (user)
function guardFor(egg: string): RunnerGuard {
  if (egg === "red-egg") {
    return { ignore: ({ spawnedOn }) => spawnedOn >= Math.round(CANNON_KILLS_FROM / TICK) };
  }
  // green and blue don't need the 4th runner to stay on its path (user)
  return { wary: egg === "blue-egg", ignore: ({ id }) => id >= LAST_RUNNER };
}

// a healer whose first food came late (e.g. at 27.6) outlives the 42.0 check on the planned foods
function outlivesWaveEnd(h: HealerApi, healerId: number): boolean {
  const healer = h.game.healers.find(({ id, dying }) => id === healerId && !dying);
  const heard = h.heard;
  return (
    healer !== undefined && heard !== null && h.me.count(heard) > 0 && deathAfter(healer, 0, h.game.tick) > WAVE_END
  );
}

function targetsDefender(h: HealerApi, healerId: number): boolean {
  const [defender] = h.game.players("defender");
  const target = h.game.healers.find(({ id }) => id === healerId)?.target;
  return defender !== undefined && target?.kind === "player" && sameTile(target.position, defender.position);
}
