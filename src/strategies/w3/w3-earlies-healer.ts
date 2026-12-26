import {
  healerScript,
  tile,
  type HealerApi,
  type PoisonFood,
  type RunnerView,
  type ScriptSteps,
  type Tile,
} from "ba-sim";
import { sameTile, waveTick } from "ba-sim/utils/basics";
import { guessPoison, waitForChattedEgg } from "ba-sim/utils/calls";
import { feedAroundRunners, feedBlocking, followHealer } from "ba-sim/utils/healer";
import { walkOffRunnerPaths, type RunnerGuard } from "ba-sim/utils/movement";
import { deathAfter, livingHealer, seenMoves } from "ba-sim/utils/penance";
import { EAST_TRAP, HEALER_SPAWN } from "ba-sim/tiles";
import { POISON_INTERVAL } from "ba-sim/mechanics";

// the healer's spots: the 6s's path, the 12s's, and in blue beside the healer spawn. The reserve's is near the runner
// cave, which keeps the red trap food within render distance of runners
const BY_TRAP = tile(46, 37);
const SIXES_PATH = tile(44, 41);
const TWELVES_PATH = tile(42, 43);
const WAIT_FOR_RESERVE = tile(41, 44);
const BY_CAVE = tile(40, 46);
const TWELVES_SPAWN_SIDE = tile(41, 45);
const RESERVE_SPAWN_SIDE = tile(43, 44);
const CALL_CHANGE = 30.0;
// a healer must die by the 42.0 check, with a poison hit to spare, since a health bar reads low
const LAST_SAFE_DEATH = waveTick(42.0) - POISON_INTERVAL;
const CANNON_KILLS_FROM = 30.0;
const GREEN_FREE_FROM = 3;
const SOUTH_WEST_OF_HEALER_SPAWN = tile(HEALER_SPAWN.x - 2, HEALER_SPAWN.y - 2);
const TWELVE_SECOND = 2;
const LURE_DROP = 17.4;
const RESERVE = 3;

// first call foods per healer by spawn order
const FIRST_CALL = [1, 6, 1];

interface Plan {
  readonly guard: RunnerGuard;
  // a spare first call food for the 24s
  readonly spare: number;
  readonly walkUntil: (to: Tile, seconds: number) => ScriptSteps;
}

/**
 * Feeds 1-6-1 (1-6-2 on tofu or worms) from fixed spots, then after the call change only healers that would outlive the
 * 42.0 check. Never bumps a runner: feeds and walks hold while the next steps would block one.
 */
export default healerScript({
  id: "w3-earlies-healer",
  name: "Earlies healer",
  role: "healer",
  waves: [3],
  formats: ["DuoAtt"],
  codes: [{ text: "W3 (24)\n1 6 1", end: 42.0 }],
  *run(h) {
    h.keepCalling();
    yield* h.stockPoison();
    // walks off as soon as it stocks and calls on the way, as in other waves; no runner is out before 6.0
    yield* h.send(h.clicks.walk(BY_TRAP));
    // the first egg and poison calls set the strat, and the calls change at 30.6
    const egg = yield* waitForChattedEgg(h);
    const guard = guardFor(h, egg);
    const firstCall = yield* h.hearCall();
    const plan: Plan = {
      guard,
      // the dispenser stocks 9 tofu, 9 worms and 8 meat, so tofu and worms leave a spare for the 24s healer
      spare: Math.max(0, h.me.count(firstCall) - FIRST_CALL.reduce((sum, foods) => sum + foods, 0)),
      walkUntil: (to, seconds) => walkOffRunnerPaths(h, to, Math.max(0, waveTick(seconds - h.time)), guard),
    };
    yield* h.waitUntilTime(2.4);
    yield* plan.walkUntil(BY_TRAP, 6.6);
    yield* h.waitUntilTime(6.6);
    yield* plan.walkUntil(SIXES_PATH, 8.4);
    yield* h.waitUntilTime(8.4);
    yield* feedAroundRunners(h, 1, FIRST_CALL[0]!, { deadline: CALL_CHANGE, ...guard });
    yield* egg === "blue-egg" ? blockReserves(h, plan, firstCall) : feedReserves(h, plan, firstCall);
    yield* h.waitUntil(() => h.heard !== firstCall, Infinity);
    // In blue the 24s can heal runner 3 standing at the cave mouth, so the guard stays wary. A runner's side tile on its
    // shorter way to its food never broke a run (bump oracle), which lets the player feed beside its path.
    const lateKeepOff = egg === "blue-egg" ? { keepOff: () => "holding" as const } : {};
    const lateGuard = { ...guard, ...lateKeepOff, food: guessPoison(h, firstCall) };
    // Only healers that would outlive the check get more food, since feeding the rest risks bumping runners. The last
    // healer first, since it has the least time left on its poison
    for (const { id } of [...h.game.healers].reverse()) {
      while (outlivesWaveEnd(h, id) && h.me.count(lateGuard.food()) > 0) {
        yield* feedBlocking(h, id, 1, lateGuard);
      }
    }
    yield* walkOffRunnerPaths(h, BY_CAVE, undefined, lateGuard);
  },
});

// the runners the healer keeps out of the way of. Blue lures runners past its spots, so standing runners count too.
// Red's cannon kills the 30s and 36s runners at spawn. The 4th runner's way doesn't matter in green and blue, nor the
// 3rd's in green
function guardFor(h: HealerApi, egg: string): RunnerGuard {
  return { ...eggGuard(h, egg), plan: true };
}

function eggGuard(h: HealerApi, egg: string): RunnerGuard {
  if (egg === "red-egg") {
    return { ignore: ({ spawnedOn }) => spawnedOn >= waveTick(CANNON_KILLS_FROM) };
  }
  if (egg === "blue-egg") {
    return { wary: true, ignore: ({ id }) => id >= h.game.runnersTotal, anyReaim: true };
  }
  // Green needs the reserves at 24.0 and 36.0, which only runners 1 and 2 decide (bump oracle). The 12s healer must die
  // by 24.0 for the 24s spawn, so the player follows it across runner 2's way right behind the runner.
  return { ignore: ({ id }) => id >= GREEN_FREE_FROM, timed: true, lure: greenLure(h) };
}

// The defender drops one food 2 south-west of the healer spawn at 17.4 for a south 6s and an east or south 12s, which
// holds the 12s off the trap until the 36s spawn. Drops show only to the dropper at first, so the healer knows it from
// the strat, until the 12s reaches it.
function greenLure(h: HealerApi): (runner: RunnerView) => Tile {
  let reached = false;
  return ({ id, position, freeMovements }) => {
    reached ||= id === TWELVE_SECOND && sameTile(position, SOUTH_WEST_OF_HEALER_SPAWN);
    const [sixFirst] = seenMoves(h, 1);
    const dropped = sixFirst === "south" && h.time >= LURE_DROP && freeMovements[0] !== "west";
    return id === TWELVE_SECOND && dropped && !reached ? SOUTH_WEST_OF_HEALER_SPAWN : EAST_TRAP;
  };
}

// In blue: the 12s and 24s are fed beside the healer spawn, and one heading for the defender is stopped in its way and
// fed beside the player. Nothing lures the 24s out west, so it targets the healer or the defender.
function* blockReserves(h: HealerApi, { guard, spare, walkUntil }: Plan, firstCall: PoisonFood): ScriptSteps {
  yield* walkUntil(TWELVES_SPAWN_SIDE, 12.0);
  yield* h.waitUntilTime(12.0);
  yield* feedBlocking(h, 2, FIRST_CALL[1]!, { deadline: CALL_CHANGE, ...guard });
  yield* walkOffRunnerPaths(h, RESERVE_SPAWN_SIDE, undefined, guard);
  yield* feedBlocking(h, RESERVE, FIRST_CALL[2]! + spare, { deadline: CALL_CHANGE, ...guard });
  yield* followReserve(h, guard, firstCall);
}

// keeps by the 24s to feed it in the next call, unless its poison kills it in time
function followReserve(h: HealerApi, guard: RunnerGuard, firstCall: PoisonFood): ScriptSteps {
  return followHealer(h, RESERVE, () => h.heard !== firstCall || !outlivesWaveEnd(h, RESERVE), guard);
}

// whether the healer's poison leaves it alive past the 42.0 check, e.g. after a late first food (27.6)
function outlivesWaveEnd(h: HealerApi, healerId: number): boolean {
  const healer = livingHealer(h, healerId);
  return healer !== undefined && deathAfter(healer, 0, h.game.tick) > LAST_SAFE_DEATH;
}

// the red healer's way: the 12s's path, then by the cave for the 24s
function* feedReserves(h: HealerApi, { guard, spare, walkUntil }: Plan, firstCall: PoisonFood): ScriptSteps {
  const feed = (healerId: number, foods: number) =>
    feedAroundRunners(h, healerId, foods, { deadline: CALL_CHANGE, ...guard });
  yield* walkUntil(TWELVES_PATH, 12.0);
  yield* h.waitUntilTime(12.0);
  yield* feed(2, FIRST_CALL[1]!);
  yield* walkUntil(WAIT_FOR_RESERVE, 20.4);
  yield* h.waitUntilTime(20.4);
  yield* walkOffRunnerPaths(h, BY_CAVE, undefined, guard);
  yield* feed(RESERVE, FIRST_CALL[2]! + spare);
  yield* followReserve(h, guard, firstCall);
}
