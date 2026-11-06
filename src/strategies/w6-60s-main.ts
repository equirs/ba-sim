import {
  sameTile,
  teammateScript,
  tile,
  type PlayerApi,
  type RunnerView,
  type ScriptSteps,
  type StallName,
} from "ba-sim";
import { NEXT_TO_TRAP } from "ba-sim/tiles";

const WEST_CANNON_RUN = tile(21, 31);
const WEST_RUN = tile(24, 41);
const FAR_FROM_SPAWN = tile(16, 45);
// at x 26, out of the healer spawn's sight
const WAITING_TILE = tile(26, 38);
// next to the healer player's block tile, reached as the 48s spawns
const BESIDE_BLOCK = tile(46, 38);
// the wave end check the main decides about, and the time to decide, a tick to equip a cape and a tick to click it
const FIRST_CHECK_TICK = 100;
const ASSESS_TIME = 58.8;
const SPAWN_INTERVAL = 10;
const FOOD_DAMAGE = 4;
const POISON_INTERVAL = 5;
// how close to the healer player a healer has to be to count on food
const IN_REACH = 3;
const MOST_TICKS = 60;
// the runners die on this tick (61.8) when the defender holds the multikill until 57.0, and tells the main
const HELD_MULTIKILL_DEATHS = 103;
// the same for a hold until 60.0 (63.0), for a last runner spawned at 42.0 or later that goes west
const LATE_RUNNER_MULTIKILL_DEATHS = 105;
const LAST_RUNNER_ID = 6;
// 42.0
const LATE_RUNNER_SPAWN_TICK = 70;
// a dying runner dies once it has stood still this long
const RUNNER_DEATH_STILL_TICKS = 3;
// the stalls a main can use while standing still, shortest first. Two chained interfaces hold the call as long as a
// 2 tick stall, without risking anti
const STALLS: readonly (readonly [ticks: number, name: StallName])[] = [
  [3, "shrink"],
  [5, "slayer-cape"],
  [6, "attack-cape"],
  [7, "agility-cape"],
  [8, "defence-cape"],
  [9, "ranged-cape"],
  [10, "farming-cape"],
  [12, "fishing-cape"],
  [13, "crafting-cape"],
  [14, "herblore-cape"],
  [15, "quest-cape"],
];

interface Estimate {
  hitpoints: number;
  readonly poison: number;
  readonly nextHit: number;
  readonly inReach: boolean;
}

function estimates(m: PlayerApi): Estimate[] {
  const [player] = m.game.positionsOf("healer");
  return m.game.healers
    .filter((healer) => !healer.dying)
    .map(({ estimatedHitpoints, poisonDamage, nextPoisonHit, position }) => ({
      hitpoints: estimatedHitpoints,
      poison: poisonDamage,
      nextHit: nextPoisonHit,
      inReach:
        player !== undefined && Math.max(Math.abs(position.x - player.x), Math.abs(position.y - player.y)) <= IN_REACH,
    }));
}

// Returns the ticks until the healers die, from their health bars. Each tick poison hits and deaths come first, then one
// food lands while any healer is in reach, so a healer finished with food dies a tick later.
function ticksToKillHealers(m: PlayerApi): number {
  const healers = estimates(m);
  for (let ticks = 1; ticks < MOST_TICKS; ticks++) {
    const tick = m.game.tick + ticks;
    healers
      .filter(({ nextHit }) => nextHit <= tick && (tick - nextHit) % POISON_INTERVAL === 0)
      .forEach((healer) => (healer.hitpoints -= healer.poison));
    const living = healers.filter(({ hitpoints }) => hitpoints > 0);
    if (living.length === 0) {
      return ticks;
    }
    const fed = living.find(({ inReach }) => inReach);
    if (fed !== undefined) {
      fed.hitpoints -= FOOD_DAMAGE;
    }
  }
  return MOST_TICKS;
}

function multikillDeaths(m: PlayerApi): number {
  const last = m.game.runner(LAST_RUNNER_ID);
  const lateAndWest =
    last !== undefined && last.spawnedOn >= LATE_RUNNER_SPAWN_TICK && last.freeMovements[0] === "west";
  return lateAndWest ? LATE_RUNNER_MULTIKILL_DEATHS : HELD_MULTIKILL_DEATHS;
}

// Returns the stall that holds the call until the last food lands and the runners die, or none if the check at 60.0 will
// do. A stall that outlasts them holds up the wave, and one that ends too soon changes the call under the healer player.
function chooseStall(m: PlayerApi): (typeof STALLS)[number] | undefined {
  const healersDie = m.game.healers.some((healer) => !healer.dying) ? m.game.tick + ticksToKillHealers(m) : 0;
  const runnersDie = m.game.runnersLeft > 0 ? multikillDeaths(m) : 0;
  const needed = Math.max(healersDie, runnersDie) - FIRST_CHECK_TICK;
  return needed < STALLS[0]![0] ? undefined : (STALLS.find(([ticks]) => ticks >= needed) ?? STALLS.at(-1));
}

function penanceLeftToSpawn(m: PlayerApi): boolean {
  const healers = m.game.healers.filter((healer) => !healer.dying).length;
  const runners = m.game.runners.filter((runner) => !runner.dying).length;
  return m.game.healersKilled + healers < m.game.healersTotal || runners < m.game.runnersLeft;
}

function healersDieNextTick(m: PlayerApi): boolean {
  const next = m.game.tick + 1;
  return m.game.healers
    .filter((healer) => !healer.dying)
    .every((healer) => {
      const poisoned = healer.poisonDamage > 0 && healer.nextPoisonHit === next;
      return healer.hitpoints - (poisoned ? healer.poisonDamage : 0) <= 0;
    });
}

function runnersDieNextTick(m: PlayerApi): boolean {
  if (
    m.game.tick + 1 === multikillDeaths(m) &&
    m.game.runners.every(({ position }) => sameTile(position, NEXT_TO_TRAP))
  ) {
    return true;
  }
  const dieNextTick = ({ dying, ticksStandingStill }: RunnerView) =>
    dying && ticksStandingStill + 1 >= RUNNER_DEATH_STILL_TICKS;
  return m.game.runnersLeft === 0 && m.game.runners.every(dieNextTick);
}

// Holds the wave end check with stacked interfaces until the last penance dies, so it runs on that tick. This doesn't
// hold the call. A check can't wait while penance are left to spawn, since it spawns them too.
function* holdWaveEndCheck(m: PlayerApi, firstCheck: number): ScriptSteps {
  let check = firstCheck;
  while (m.game.healersKilled < m.game.healersTotal || m.game.runners.length > 0 || m.game.runnersLeft > 0) {
    if (m.game.tick < check - 1) {
      yield* m.wait();
      continue;
    }
    if (penanceLeftToSpawn(m) || (runnersDieNextTick(m) && healersDieNextTick(m))) {
      check += SPAWN_INTERVAL;
      yield* m.wait();
    } else {
      check++;
      yield* m.stall("stacked-interface");
    }
  }
}

/**
 * Picks one stall at 58.8 for a wave that won't end by 60.0, which has to be running at 60.0 to push back the check. A
 * cape takes a tick to equip, then the click lands at 60.0. Then the check is held for the last death.
 */
function* extendWave(m: PlayerApi): ScriptSteps {
  yield* m.waitUntilTime(ASSESS_TIME);
  const stall = chooseStall(m);
  yield* m.wait();
  if (stall === undefined) {
    yield* holdWaveEndCheck(m, FIRST_CHECK_TICK);
  } else {
    m.note(`extended the wave by ${stall[0]} ticks`);
    yield* m.stall(stall[1]);
    yield* holdWaveEndCheck(m, FIRST_CHECK_TICK + stall[0]);
  }
}

/** Waits far from the healers, then gives the 48s another target beside the healer player, and extends if needed. */
export default teammateScript({
  id: "w6-60s-main",
  name: "60s main attacker",
  role: "attacker",
  waves: [6],
  *run(m) {
    yield* m.send(m.clicks.walk(WEST_CANNON_RUN));
    yield* m.waitUntilTime(2.4);
    yield* m.send(m.clicks.walk(WEST_RUN));
    yield* m.waitUntilTime(3.0);
    yield* m.send(m.clicks.walk(FAR_FROM_SPAWN));
    yield* m.waitUntilTime(39.0);
    yield* m.send(m.clicks.walk(WAITING_TILE));
    yield* m.waitUntilTime(42.0);
    yield* m.send(m.clicks.walk(BESIDE_BLOCK));
    yield* extendWave(m);
  },
});
