import { attackerScript, tile, type AttackerApi, type ScriptSteps, type StallName } from "ba-sim";
import { darkBowWhileWaiting, fightWest, inSpawnSightBefore, tagSixFirst } from "ba-sim/utils/attacker";
import { chebyshev, sameTile, waveTick, eachTick, typedTime } from "ba-sim/utils/basics";
import { launcherDistance } from "ba-sim/utils/cannon";
import { TEN_RUN_UP } from "ba-sim/utils/movement";
import { feedEstimate, poisonEstimate, type PoisonEstimate, poisonHit } from "ba-sim/utils/penance";
import {
  guaranteedInterface,
  holdWaveEndCheck,
  waitForHealerOut,
  heldCapes,
  SHOT_INTERVAL,
} from "ba-sim/utils/wave-end";
import { FortyEightLure } from "ba-sim/presets";
import { WEST_LAUNCHER } from "ba-sim/tiles";
import { RED_DAMAGE, SPAWN_INTERVAL_TICKS, STALL_TICKS } from "ba-sim/mechanics";

// in range of the fighter spawn, out of healer los
const FIGHTER_WAIT = tile(16, 44);
// in healer spawn los, so the 48s can lure on you
const LURE_THE_48S = tile(24, 36);
const SECOND_CALL = 30.0;
const FORTY_EIGHT_SECOND = 6;
const LEAVE_THE_LURE_TICKS = 9;
// Latest you can leave the lure tile to park the 48s on (23,31) before the 60s's lure. Takes about 7 ticks to walk
// around the cannon.
const PARK_THE_48S_BY = 55.2;

interface Estimate extends PoisonEstimate {
  readonly cannonDistance: number;
}

/**
 * Kill fighters from out of healer los, then lure the 48s at its spawn.
 * If you get it, stand on the cannon ramp to keep it in the pocket at (23,31). If not, lure the 60s beside the cannon
 * and pin it on (24,34) for direct reds.
 * Once the call changes, stall to dupe reds until about when healers die.
 */
export default attackerScript({
  id: "w10-reg-main",
  name: "Reg main",
  role: "attacker",
  waves: [10],
  formats: ["DuoAtt"],
  *run(m) {
    m.keepCalling();
    // stand beside 2a in first call, same as the X strats
    const fight = {
      kind: "fighter",
      home: FIGHTER_WAIT,
      specs: [],
      runUp: TEN_RUN_UP,
      // only main goes in healer spawn los, and not in first call
      offLimits: inSpawnSightBefore(SECOND_CALL),
    } as const;
    yield* fightWest(m, { ...fight, ...tagSixFirst(m, "fighter") }, { done: () => fightersDone(m) });
    yield* m.startWalking(LURE_THE_48S);
    // dark bow anything in reach while waiting on the lure tile
    yield* darkBowWhileWaiting(m, () => m.time >= 48.0);
    yield* waitForHealerOut(m, FORTY_EIGHT_SECOND);
    const fortyEight = m.game.tick;
    if (!m.game.healerSpawnCanSee(m.me.position)) {
      m.note("unseen by the 48s at its spawn");
    }
    const lure = new FortyEightLure(m);
    const leave = () => m.game.tick >= fortyEight + LEAVE_THE_LURE_TICKS || m.time >= PARK_THE_48S_BY;
    yield* eachTick(() => lure.watch(), darkBowWhileWaiting(m, leave));
    yield* eachTick(() => lure.watch(), lureTheSixty(m, lure));
    // stalling over the call change would delay healer's last call
    yield* m.waitUntilTime(60.6);
    yield* forceWaveEnd(m);
  },
});

const LAST_COMBAT_SPAWN = 42.0;
// latest you can leave fighters and still make the lure tile by 48.0
const LEAVE_THE_FIGHTERS = 45.0;

function fightersDone(m: AttackerApi): boolean {
  const fightersLeft = m.game.combatNpcs.some(({ kind, dying }) => kind === "fighter" && !dying);
  return (m.time >= LAST_COMBAT_SPAWN && !fightersLeft) || m.time >= LEAVE_THE_FIGHTERS;
}

// on the west cannon's ramp, a 48s following you gets stuck in the pocket at (23,31)
const ON_THE_RAMP = tile(21, 31);
// In the 60s's los beside the cannon. Once it's on you, run onto the cannon to pin it diagonally on (24,34), the
// closest tile to the launcher.
const LURE_THE_60S = tile(25, 32);
const PIN_THE_60S = tile(23, 33);
const MOST_LURE_TICKS = 6;
const SIXTY_SECOND = 7;

// Lure the 60s beside the cannon, then pin it on (24,34). If you have the 48s, you need to stay on the ramp to keep it
// in the pocket, so def takes the 60s. The 48s might come late, e.g. after a spray.
function* lureTheSixty(m: AttackerApi, lure: FortyEightLure): ScriptSteps {
  if (!lure.onMe) {
    yield* m.startWalking(LURE_THE_60S);
    yield* m.waitUntil(() => m.game.healersOut >= SIXTY_SECOND || lure.onMe, Infinity);
  }
  if (lure.onMe) {
    yield* m.walkTo(ON_THE_RAMP);
    return;
  }
  const lured = yield* m.waitUntil(() => luredOnMe(m, SIXTY_SECOND), MOST_LURE_TICKS);
  if (!lured) {
    m.note("the 60s didn't follow");
  }
  yield* m.walkTo(PIN_THE_60S);
}

// whether you can see the healer and it's on you
function luredOnMe(m: AttackerApi, id: number): boolean {
  const healer = m.game.healer(id);
  return healer?.target?.kind === "player" && sameTile(healer.target.position, m.me.position);
}

function* forceWaveEnd(m: AttackerApi): ScriptSteps {
  const lastSpawn = m.game.lastSeenHealer(SIXTY_SECOND)?.healer.spawnedOn ?? m.game.tick;
  const chosen = chooseStall(m, lastSpawn);
  if (chosen === null) {
    m.note("no stall item to force the wave end with");
    yield* holdWaveEndCheck(m);
    return;
  }
  const { stall, end } = chosen;
  const ticks = STALL_TICKS[stall];
  m.note(`stalled ${ticks} ticks`);
  // equip the cape at least a tick before emoting, which delays the stall by a tick
  const chosenOn = m.game.tick;
  yield* m.wearForStall(stall);
  // always call the end, it varies a lot on wave 10
  m.chat(typedTime(end + m.game.tick - chosenOn));
  // use the guaranteed interface with the stall if the last healer looks like it'll outlive it
  const start = m.game.tick + 1;
  const outlasts = lastDeath(m, start, ticks) > start + ticks;
  yield* m.stall(stall, ...(outlasts ? guaranteedInterface(m) : []));
  yield* holdWaveEndCheck(m);
}

// earliest end for Reg 10, realistically it's 75.0-78.0
const EARLIEST_END = 75.0;
const ROCK_PETS: readonly StallName[] = ["stay-rock", "fetch-rock"];

/**
 * Pick the stall that ends the wave soonest, and the longest if there's a tie since it dupes more eggs. Only use a rock
 * pet if it ends sooner than every cape.
 * A check during a stall is pushed to when it ends, then stacked interfaces hold it for the last death. Returns the
 * stall and the wave end tick, or null if you don't have any.
 */
function chooseStall(m: AttackerApi, lastSpawn: number): { readonly stall: StallName; readonly end: number } | null {
  const start = m.game.tick + 1;
  const end = (stall: StallName) => {
    const ticks = STALL_TICKS[stall];
    const pushed = checkFrom(lastSpawn, start) < start + ticks;
    return Math.max(pushed ? start + ticks : 0, lastDeath(m, start, ticks), waveTick(EARLIEST_END));
  };
  const best = (stalls: readonly StallName[]) =>
    [...stalls].sort((a, b) => end(a) - end(b) || STALL_TICKS[b] - STALL_TICKS[a])[0];
  const cape = best(heldCapes(m));
  const rock = best(ROCK_PETS.filter((name) => m.me.canStall(name)));
  const stall = cape === undefined || (rock !== undefined && end(rock) < end(cape)) ? rock : cape;
  return stall === undefined ? null : { stall, end: end(stall) };
}

// first check at or after this tick, counting from the last healer's spawn
function checkFrom(lastSpawn: number, tick: number): number {
  return lastSpawn + Math.ceil(Math.max(tick - lastSpawn, 0) / SPAWN_INTERVAL_TICKS) * SPAWN_INTERVAL_TICKS;
}

const MOST_TICKS = 60;
const SHOOTERS = 3;
// healer's last call: 3 more on the 48s, 7 on the 60s
const LAST_CALL_FOODS = 10;

/**
 * When the last healer dies if a stall from `start` holds the eggs for `ticks`, going by health bars.
 * Assumes every healer that matters is at the cannon. Poison hits first each tick, then healer feeds the healthiest one
 * once a tick after arriving, and reds from every shooter hit the one nearest the cannon.
 */
function lastDeath(m: AttackerApi, start: number, ticks: number): number {
  const healers = estimates(m);
  const feedFrom = firstFoodTick(m);
  let foods = LAST_CALL_FOODS;
  for (let tick = m.game.tick + 1; tick < m.game.tick + MOST_TICKS; tick++) {
    healers.forEach((healer) => poisonHit(healer, tick));
    const living = () => healers.filter(({ hitpoints }) => hitpoints > 0);
    if (living().length === 0) {
      return tick;
    }
    const fed = living().sort((a, b) => b.hitpoints - a.hitpoints)[0];
    if (fed !== undefined && tick >= feedFrom && foods > 0) {
      feedEstimate(fed, tick);
      foods--;
    }
    const nearest = living().sort((a, b) => a.cannonDistance - b.cannonDistance)[0];
    if (nearest !== undefined && tick >= start && tick < start + ticks && (tick - start) % SHOT_INTERVAL === 0) {
      nearest.hitpoints -= SHOOTERS * RED_DAMAGE;
    }
  }
  return m.game.tick + MOST_TICKS;
}

// health bars of living healers
function estimates(m: AttackerApi): Estimate[] {
  return Array.from({ length: m.game.healersOut }, (_, i) => estimate(m, i + 1)).filter(
    (healer): healer is Estimate => healer !== undefined && healer.hitpoints > 0,
  );
}

// health bar plus any poison since you last saw it, e.g. an 18s dying out of view
function estimate(m: AttackerApi, id: number): Estimate | undefined {
  const inView = m.game.healer(id);
  const seen = inView === undefined ? m.game.lastSeenHealer(id) : { healer: inView, seenOn: m.game.tick };
  if (seen === undefined || seen.healer.dying) {
    return undefined;
  }
  const healer = {
    ...poisonEstimate(seen.healer),
    cannonDistance: launcherDistance(seen.healer.position, WEST_LAUNCHER),
  };
  for (let tick = seen.seenOn + 1; tick <= m.game.tick; tick++) {
    poisonHit(healer, tick);
  }
  return healer;
}

// ticks from healer reaching the cannon to their first food
const FIRST_FOOD_TICKS = 2;

// when healer starts feeding at the cannon, running 2 tiles a tick
function firstFoodTick(m: AttackerApi): number {
  const healer = m.game.players("healer")[0]?.position;
  const distance = healer === undefined ? 0 : chebyshev(healer, m.me.position);
  return m.game.tick + Math.ceil(distance / 2) + FIRST_FOOD_TICKS;
}
