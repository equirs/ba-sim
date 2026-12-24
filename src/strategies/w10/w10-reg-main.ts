import { attackerScript, tile, type AttackerApi, type ScriptSteps, type StallName } from "ba-sim";
import { darkBowWhileWaiting, fightWest, inSpawnSightBefore, tagSpawnFirst } from "ba-sim/utils/attacker";
import { chebyshev, sameTile, waveTick, eachTick, typedTime } from "ba-sim/utils/basics";
import { launcherDistance } from "ba-sim/utils/cannon";
import { TEN_RUN_UP } from "ba-sim/utils/movement";
import { feedEstimate, poisonEstimate, type PoisonEstimate, poisonHit } from "ba-sim/utils/penance";
import { guaranteedInterface, holdWaveEndCheck, waitForHealerOut } from "ba-sim/utils/wave-end";
import { FortyEightLure } from "ba-sim/presets";
import { WEST_LAUNCHER } from "ba-sim/tiles";

// out of the healers' sight, in range of the fighter spawn
const FIGHTER_WAIT = tile(16, 44);
// in sight of the healer spawn, so the 48s can target the main
const LURE_THE_48S = tile(24, 36);
// on the west cannon's ramp, where a 48s that follows the main stops in the pocket on (23, 31)
const ON_THE_RAMP = tile(21, 31);
// In the 60s's sight beside the cannon. Once it follows the main, a run onto the cannon pins it diagonally on (24, 34),
// the nearest tile to the launcher, for direct red eggs.
const LURE_THE_60S = tile(25, 32);
const PIN_THE_60S = tile(23, 33);
const MOST_LURE_TICKS = 6;
// the earliest Reg 10 ends, so the main calls 75.0-78.0 for a realistic end
const EARLIEST_END = 75.0;
// the 6s fighter, which the main clicks to tag at 9.0 so it doesn't wander off to a teammate
const SIX_FIGHTER = { kind: "fighter", spawn: 6.0, at: 9.0 } as const;
const SECOND_CALL = 30.0;
const LAST_COMBAT_SPAWN = 42.0;
// the latest the main leaves the fighters and still reaches the lure tile by 48.0
const LEAVE_THE_FIGHTERS = 45.0;
const FORTY_EIGHT_SECOND = 6;
const SIXTY_SECOND = 7;
const LEAVE_THE_LURE_TICKS = 9;
// the latest the main leaves the lure tile and parks a following 48s on (23, 31) before the 60s's lure. The walk goes
// around the cannon and takes about 7 ticks
const PARK_THE_48S_BY = 55.2;
const SPAWN_INTERVAL = 10;
type Stall = readonly [ticks: number, name: StallName];

// the running stalls a main can use while standing still, which hold the egg count. Mains reach for capes first
const CAPES: readonly Stall[] = [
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
  [15, "strength-cape"],
  [20, "smithing-cape"],
  [20, "woodcutting-cape"],
  [25, "cooking-cape"],
];
// the achievement cape's emote needs 2 clear tiles south of the player
const ACHIEVEMENT_CAPE: Stall = [32, "achievement-cape"];
const ROCK_PETS: readonly Stall[] = [
  [17, "stay-rock"],
  [18, "fetch-rock"],
];
const MOST_TICKS = 60;
const RED_DAMAGE = 3;
// a shooter's gap between shots, from the egg's flight and a tick to click again
const SHOT_INTERVAL = 6;
const SHOOTERS = 3;
// the healer player's last call: 3 more on the 48s and 7 on the 60s
const LAST_CALL_FOODS = 10;
// ticks from the healer player's arrival at the cannon to their first food
const FIRST_FOOD_TICKS = 2;

interface Estimate extends PoisonEstimate {
  readonly cannonDistance: number;
}

// the living healers' health bars
function estimates(m: AttackerApi): Estimate[] {
  return Array.from({ length: m.game.healersOut }, (_, i) => estimate(m, i + 1)).filter(
    (healer): healer is Estimate => healer !== undefined && healer.hitpoints > 0,
  );
}

// the healer's health bar, with the poison played out since the main last saw it, e.g. an 18s dying out of view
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

// whether the healer in view targets the main
function luredOnMe(m: AttackerApi, id: number): boolean {
  const healer = m.game.healer(id);
  return healer?.target?.kind === "player" && sameTile(healer.target.position, m.me.position);
}

// Lures the 60s beside the cannon, then pins it diagonally on (24, 34). A 48s on the main stays in the pocket only
// while the main stays on the ramp, so the defender takes the 60s then. The 48s can come late, e.g. after a spray.
function* lureTheSixty(m: AttackerApi, lure: FortyEightLure): ScriptSteps {
  if (!lure.onMe) {
    yield* m.send(m.clicks.walk(LURE_THE_60S));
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

// the tick the healer player starts feeding at the cannon, running 2 tiles a tick
function firstFoodTick(m: AttackerApi): number {
  const healer = m.game.players("healer")[0]?.position;
  const distance = healer === undefined ? 0 : chebyshev(healer, m.me.position);
  return m.game.tick + Math.ceil(distance / 2) + FIRST_FOOD_TICKS;
}

/**
 * Returns the tick the last healer dies on if a running stall from `start` holds the egg count for `ticks`, from health
 * bars. The strat brings every healer that matters to the cannon. Poison hits come first each tick. Then the healer
 * player feeds the healthiest healer once a tick after arriving, for the last call's food. Red eggs from every shooter
 * during the stall hit the healer nearest the cannon.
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

// the first check at or after the tick, from the last healer's spawn check
function checkFrom(lastSpawn: number, tick: number): number {
  return lastSpawn + Math.ceil(Math.max(tick - lastSpawn, 0) / SPAWN_INTERVAL) * SPAWN_INTERVAL;
}

// the capes the main has, with the achievement cape where its emote has room
function capes(m: AttackerApi): readonly Stall[] {
  const { x, y } = m.me.position;
  const clearSouth = m.game.isWalkable(tile(x, y - 1)) && m.game.isWalkable(tile(x, y - 2));
  return held(m, clearSouth ? [...CAPES, ACHIEVEMENT_CAPE] : CAPES);
}

function held(m: AttackerApi, stalls: readonly Stall[]): readonly Stall[] {
  return stalls.filter(([, name]) => m.me.canStall(name));
}

/**
 * Returns the stall that ends the wave soonest, the longest among ties, so it dupes the most eggs, with the tick it ends
 * the wave on, or null without any. A rock pet stall only wins when it ends the wave sooner than every cape. A stall
 * pushes a check due during it to the tick it ends, and the wave ends on a check with every healer dead. Stacked
 * interfaces then hold the check for the last death.
 */
function chooseStall(m: AttackerApi, lastSpawn: number): { readonly stall: Stall; readonly end: number } | null {
  const start = m.game.tick + 1;
  const end = ([ticks]: Stall) => {
    const pushed = checkFrom(lastSpawn, start) < start + ticks;
    return Math.max(pushed ? start + ticks : 0, lastDeath(m, start, ticks), waveTick(EARLIEST_END));
  };
  const best = (stalls: readonly Stall[]) => [...stalls].sort((a, b) => end(a) - end(b) || b[0] - a[0])[0];
  const cape = best(capes(m));
  const rock = best(held(m, ROCK_PETS));
  const stall = cape === undefined || (rock !== undefined && end(rock) < end(cape)) ? rock : cape;
  return stall === undefined ? null : { stall, end: end(stall) };
}

function* forceWaveEnd(m: AttackerApi): ScriptSteps {
  const lastSpawn = m.game.lastSeenHealer(SIXTY_SECOND)?.healer.spawnedOn ?? m.game.tick;
  const chosen = chooseStall(m, lastSpawn);
  if (chosen === null) {
    m.note("no stall item to force the wave end with");
    yield* holdWaveEndCheck(m);
    return;
  }
  const {
    stall: [ticks, name],
    end,
  } = chosen;
  m.note(`stalled ${ticks} ticks`);
  // mains wear a cape at least a tick ahead of its emote, which puts the stall off by that tick
  const chosenOn = m.game.tick;
  yield* m.wearForStall(name);
  // the end varies a lot on wave 10, so the main always calls it
  m.chat(typedTime(end + m.game.tick - chosenOn));
  // the guaranteed interface goes with a stall the last healer looks set to outlive
  const start = m.game.tick + 1;
  const outlasts = lastDeath(m, start, ticks) > start + ticks;
  yield* m.stall(name, ...(outlasts ? guaranteedInterface(m) : []));
  yield* holdWaveEndCheck(m);
}

function fightersDone(m: AttackerApi): boolean {
  const fightersLeft = m.game.combatNpcs.some(({ kind, dying }) => kind === "fighter" && !dying);
  return (m.time >= LAST_COMBAT_SPAWN && !fightersLeft) || m.time >= LEAVE_THE_FIGHTERS;
}

/**
 * Kills fighters from out of the healers' sight, then lures the 48s at its spawn. With the 48s, it keeps it in the
 * pocket on (23, 31) from the cannon's ramp. Without it, it lures the 60s beside the cannon and pins it on (24, 34) for
 * direct reds. Once the call changes, it picks a stall that dupes red eggs until about when the healers die.
 */
export default attackerScript({
  id: "w10-reg-main",
  name: "Reg main",
  role: "attacker",
  waves: [10],
  formats: ["DuoAtt"],
  *run(m) {
    m.keepCalling();
    // settles on its tile in the first call like the X mains, beside the 2a
    const fight = {
      kind: "fighter",
      home: FIGHTER_WAIT,
      specs: [],
      runUp: TEN_RUN_UP,
      // only the main enters the healer spawn's sight, and never in the first call
      offLimits: inSpawnSightBefore(SECOND_CALL),
    } as const;
    yield* fightWest(m, { ...fight, ...tagSpawnFirst(m, SIX_FIGHTER) }, { done: () => fightersDone(m) });
    yield* m.send(m.clicks.walk(LURE_THE_48S));
    // leftovers in reach of the lure tile take a dark bow shot while the main waits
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
    // a stall over the call change would hold the healer player's last call
    yield* m.waitUntilTime(60.6);
    yield* forceWaveEnd(m);
  },
});
