import {
  attackerScript,
  tile,
  type CombatNpcView,
  type AttackerApi,
  type ScriptSteps,
  type StallName,
  type Tile,
  type PlayerApi,
} from "ba-sim";
import {
  attackOnce,
  bowFor,
  bowFromSpot,
  clawsBefore,
  darkBowLast,
  fightCombatNpcs,
  switchTo,
  takeArrows,
} from "ba-sim/utils/attacker";
import { chebyshev, sameTile, TICK, waveTick, typedTime } from "ba-sim/utils/basics";
import { pinningTile, runUpWest } from "ba-sim/utils/movement";
import { luredOntoRole, spawnedAt, ticksToKillHealers } from "ba-sim/utils/penance";
import {
  dyingRunnersDieWithin,
  guaranteedInterface,
  holdWaveEndCheck,
  lobbyWalk,
  runnersDeathTick,
} from "ba-sim/utils/wave-end";
import { runnerShotCalled } from "ba-sim/presets";
import { EAST_OF_TRAP, FIGHTER_CAVE, RUN_UP_WEST_START } from "ba-sim/tiles";

// by the fighter spawn, out of the healers' sight
const FIGHTER_SIDE = tile(18, 44);
// at x 26, out of the healer spawn's sight, in dark bow range of the ranger spawn
const WAITING_TILE = tile(26, 38);
// the fighters the main claw specs as they spawn
const SPECCED_SPAWNS = [30.0, 36.0];
const TO_THE_CAVE = 34.8;
const LEAVE_THE_FIGHTERS = 37.2;
// how close the main has to be to a fresh specced fighter to walk in and claw spec it as its tag
const SPEC_REACH = 4;
const LAST_RANGER_SPAWN = 42.0;
// the arena's west edge, out of the healers' sight, which the fighters follow the main to between bow shots. A tile
// south of the 2nd attacker's, so players can tell the attackers apart
const WEST_EDGE = tile(16, 44);
// an attack takes a tick or two, which leaves the main free to pick a stall at 58.8
const LAST_ATTACK = 57.6;
// next to the healer player's block tile, reached as the 48s spawns
const BESIDE_BLOCK = tile(46, 38);
// the way to the block, along which the main watches whom the 48s targets
const ROUTE_START = tile(38, 36);
const LOOKOUT = tile(46, 36);
// a column west of the healer player, which reaches the hemming tile without phasing through them
const HEMMING_APPROACH = tile(45, 38);
// south-west of the healer player's block, which hems in a 48s lured onto them
const HEMMING_TILE = tile(45, 40);
const HEMMING_CLICK = 50.4;
const FORTY_EIGHT_SPAWN = 48.0;
// the wave end check the main decides about, and the time to decide, a tick to equip a cape and a tick to click it
const FIRST_CHECK_TICK = 100;
const ASSESS_TIME = 58.8;
// the runners die on this tick (61.8) when the defender holds the multikill until 57.0, and tells the main
const HELD_MULTIKILL_DEATHS = 103;
// the same for a hold until 60.0 (63.0), for a last runner spawned at 42.0 or later that goes west
const LATE_RUNNER_MULTIKILL_DEATHS = 105;
// after a "shoot runner" call at 54.0 the stack dies at 55.8, the reds hit the stray about 7 ticks later, and it dies 2
// ticks after that
const SHOT_RUNNER_DEATHS = 103;
const LAST_RUNNER_ID = 6;
// 42.0
const LATE_RUNNER_SPAWN_TICK = 70;
type TimedStall = readonly [ticks: number, name: StallName];
// stalls the main starts at 60.0 to hold the call change, shortest first. Stacked interfaces hold the check after them,
// as most mains do
const SHORT_STALLS: readonly TimedStall[] = [
  [1, "mind-shield"],
  [2, "commorb"],
  [3, "shrink"],
];
// capes for healers that outlive a shrink, which hold the call until the player healer's food is used
const CAPES: readonly TimedStall[] = [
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
];

const isSpecced = (npc: CombatNpcView) => npc.kind === "fighter" && SPECCED_SPAWNS.some((at) => spawnedAt(npc, at));
// claws for the specced fighters, else the venator bow when its arrows can bounce, else the bow
const loadoutFor = (m: AttackerApi) => (npc: CombatNpcView) => (isSpecced(npc) ? "claws" : bowFor(m, npc));

function multikillDeaths(m: PlayerApi): number {
  if (runnerShotCalled(m)) {
    return SHOT_RUNNER_DEATHS;
  }
  const last = m.game.runner(LAST_RUNNER_ID);
  const lateAndWest =
    last !== undefined && last.spawnedOn >= LATE_RUNNER_SPAWN_TICK && last.freeMovements[0] === "west";
  return lateAndWest ? LATE_RUNNER_MULTIKILL_DEATHS : HELD_MULTIKILL_DEATHS;
}

// Returns the stall that holds the call until the last food lands and the runners die, or none if the note and tablet
// will do. Healers that outlive a shrink get a cape over the call change.
function chooseStall(m: AttackerApi): TimedStall | undefined {
  const healersDie = healerDeaths(m);
  if (healersDie <= FIRST_CHECK_TICK && runnerShotCalled(m)) {
    return shotRunnerStall(m);
  }
  const runnersDie = runnerDeaths(m);
  const [short, capes] = [held(m, SHORT_STALLS), held(m, CAPES)];
  const longestShort = short.at(-1)?.[0] ?? 0;
  if (healersDie - FIRST_CHECK_TICK > longestShort && capes.length > 0) {
    return covering(capes, healersDie - FIRST_CHECK_TICK);
  }
  const needed = Math.max(healersDie, runnersDie) - FIRST_CHECK_TICK;
  return needed < 1 ? undefined : (covering(short, needed) ?? capes[0]);
}

// A call change breaks the note and tablet, so a shot runner that dies after the check needs a stall over it. Without
// reds flying at it yet, it dies too late for any stall to hold the check.
function shotRunnerStall(m: AttackerApi): TimedStall | undefined {
  const runnersDie = runnersDeathTick(m);
  if (runnersDie <= FIRST_CHECK_TICK || runnersDie === Infinity) {
    return undefined;
  }
  return covering(held(m, SHORT_STALLS), runnersDie - FIRST_CHECK_TICK);
}

// the tick the main expects the last healer to die on, or 0 with none left
function healerDeaths(m: AttackerApi): number {
  return m.game.healers.some((healer) => !healer.dying) ? m.game.tick + ticksToKillHealers(m) : 0;
}

function runnerDeaths(m: AttackerApi): number {
  return m.game.runnersLeft > 0 ? multikillDeaths(m) : 0;
}

// the shortest stall that lasts the ticks, else the longest
function covering(stalls: readonly TimedStall[], ticks: number): TimedStall | undefined {
  return stalls.find(([length]) => length >= ticks) ?? stalls.at(-1);
}

// the stalls the main has the items for, e.g. no commorb in the default loadout
function held(m: AttackerApi, stalls: readonly TimedStall[]): readonly TimedStall[] {
  return stalls.filter(([, name]) => m.me.canStall(name));
}

function runnersDieWithin(m: PlayerApi, ticks: number): boolean {
  const ticksToMultikill = multikillDeaths(m) - m.game.tick;
  if (
    ticksToMultikill >= 1 &&
    ticksToMultikill <= ticks &&
    m.game.runners.every(({ position }) => sameTile(position, EAST_OF_TRAP))
  ) {
    return true;
  }
  return dyingRunnersDieWithin(m, ticks);
}

/**
 * Picks a stall at 58.8 for a wave that won't end by 60.0, which has to be running at 60.0 to push back the check. A
 * cape is worn on the tick between, as mains wear it at least a tick ahead of the emote, so the click lands at 60.0.
 * Then the check is held for the last death. The main calls the stall's end, when the wave ends at the earliest, e.g.
 * "61.8". A wave that ends on the 60.0 check ends with the main walking into the lobby.
 */
function* extendWave(m: AttackerApi): ScriptSteps {
  yield* m.waitUntilTime(ASSESS_TIME);
  const stall = chooseStall(m);
  // a short stall needs no cape, so it goes by a tick fresher look
  const short = stall === undefined || SHORT_STALLS.includes(stall);
  if (short) {
    yield* m.wait();
  } else {
    yield* m.wearForStall(stall[1]);
    yield* m.waitUntilTime(ASSESS_TIME + TICK);
  }
  yield* stallAndHold(m, short ? chooseStall(m) : stall);
}

function* stallAndHold(m: AttackerApi, stall: TimedStall | undefined): ScriptSteps {
  if (stall === undefined) {
    // A wave that ends on the 60.0 check only needs the main walking into the lobby then. The walk waits for the last
    // look, since a cape started while moving stalls a tick longer.
    yield* m.send(lobbyWalk(m));
    yield* holdWaveEndCheck(m, runnersDieWithin);
  } else {
    m.note(`extended the wave by ${stall[0]} ticks`);
    m.chat(typedTime(FIRST_CHECK_TICK + stall[0]));
    // the guaranteed interface goes with a stall the last death looks set to outlast
    const outlasts = Math.max(healerDeaths(m), runnerDeaths(m)) > FIRST_CHECK_TICK + stall[0];
    yield* m.stall(stall[1], ...(outlasts ? guaranteedInterface(m) : []));
    yield* holdWaveEndCheck(m, runnersDieWithin);
  }
}

// leaves the 60.0 check alone until 58.8, so the stall fits the wave end as it nears
function* finishWave(m: AttackerApi): ScriptSteps {
  const spot = yield* takeBlockSpot(m);
  if (sameTile(spot, HEMMING_TILE)) {
    yield* pinFortyEight(m);
  }
  yield* fightFromTheBlock(m, sameTile(spot, HEMMING_TILE) ? m.me.position : spot);
  yield* extendWave(m);
}

const fortyEight = (m: AttackerApi) => m.game.healers.find(({ spawnedOn }) => spawnedOn >= waveTick(FORTY_EIGHT_SPAWN));

// a 48s that bounces off the healer player gets pinned against a wall or the healer player where it can
function* pinFortyEight(m: AttackerApi): ScriptSteps {
  yield* m.waitUntil(() => sameTile(m.me.position, HEMMING_TILE) || m.time >= LAST_ATTACK);
  for (let healer = fortyEight(m); healer !== undefined && !healer.dying; healer = fortyEight(m)) {
    if (m.time >= LAST_ATTACK - TICK / 2) {
      return;
    }
    const spot = pinningTile(m, healer);
    if (!sameTile(spot, m.me.position) && !sameTile(spot, m.me.destination ?? m.me.position)) {
      yield* m.send(m.clicks.walk(spot));
    } else if (!(yield* bowFromSpot(m, m.me.position))) {
      yield* m.wait();
    }
  }
}

// Walks along the way to the block until the 48s has a target, then returns the main's spot by the block. A 48s on the
// healer player gets hemmed in from 50.4, which limits where it walks. The path to that tile passes west of the healer
// player, never over them.
function* takeBlockSpot(m: AttackerApi): ScriptSteps<Tile> {
  yield* m.walkTo(ROUTE_START);
  yield* m.send(m.clicks.walk(LOOKOUT));
  yield* m.waitUntil(() => (fortyEight(m)?.target ?? null) !== null || m.time >= HEMMING_CLICK);
  const healer = fortyEight(m);
  const onHealer = healer !== undefined && luredOntoRole(m, healer, "healer");
  if (!onHealer) {
    yield* m.send(m.clicks.walk(BESIDE_BLOCK));
    return BESIDE_BLOCK;
  }
  m.note("hemmed in the 48s");
  yield* m.walkTo(HEMMING_APPROACH);
  yield* m.waitUntilTime(HEMMING_CLICK);
  yield* m.send(m.clicks.walk(HEMMING_TILE));
  return HEMMING_TILE;
}

// a fighter or ranger that outlived the west follows the main east, e.g. a 36s fighter that lived through its spec. The
// main bows it from beside the block, and walks back after each attack
function* fightFromTheBlock(m: AttackerApi, spot: Tile): ScriptSteps {
  yield* m.waitUntil(() => sameTile(m.me.position, spot) || m.time >= LAST_ATTACK);
  while (m.time < LAST_ATTACK - TICK / 2) {
    if (!(yield* bowFromSpot(m, spot))) {
      yield* m.wait();
    }
  }
}

// the 6s ranger is in bow range a tick before the 6s fighter, so the main tags it once first
function* tagSixesRanger(m: AttackerApi): ScriptSteps {
  yield* m.waitUntil(() => m.game.combatNpcs.some(({ kind }) => kind === "ranger"));
  const ranger = m.game.combatNpcs.find((npc) => npc.kind === "ranger" && !npc.dying);
  if (ranger !== undefined) {
    yield* attackOnce(m, ranger, { loadout: "bow" });
  }
}

// a specced fighter spawning near the main, the 36s at the cave, gets the claw spec as its tag. Any other gets a bow
// tag from range at once, and the 30s its claw spec once the main fights it
function* tagFresh(m: AttackerApi, fresh: CombatNpcView): ScriptSteps {
  const beside = chebyshev(m.me.position, fresh.position) <= SPEC_REACH;
  yield* isSpecced(fresh) && beside
    ? attackOnce(m, fresh, { loadout: "claws", spec: true })
    : attackOnce(m, fresh, { loadout: () => bowFor(m, fresh) });
}

/**
 * Bow-tags each fighter as soon as an attack is ready after it spawns, which keeps them all coming to the attackers by
 * the rangers. Fights the nearest between spawns while moving toward the west edge: claw specs for the 30s and 36s,
 * else a bow.
 */
function* killFighters(m: AttackerApi): ScriptSteps {
  const tagged = new Set<number>();
  const untagged = () => m.game.combatNpcs.find((npc) => npc.kind === "fighter" && !npc.dying && !tagged.has(npc.id));
  const fightUntil = function* (until: number, home: typeof FIGHTER_SIDE, kiteTo?: typeof WEST_EDGE): ScriptSteps {
    while (m.time < until) {
      const fresh = untagged();
      if (fresh !== undefined) {
        tagged.add(fresh.id);
        yield* tagFresh(m, fresh);
      } else {
        const ready = clawsBefore(m, SPECCED_SPAWNS);
        const plan = { prefer: "fighter" as const, loadout: loadoutFor(m), spec: isSpecced, ready, home };
        const done = () => m.time >= until || untagged() !== undefined;
        yield* fightCombatNpcs(m, kiteTo === undefined ? { ...plan, done } : { ...plan, kiteTo, done });
      }
    }
  };
  yield* fightUntil(TO_THE_CAVE, FIGHTER_SIDE, WEST_EDGE);
  // the 36s spawns beside the main at the cave, where the claw spec is its tag
  yield* m.send(...switchTo(m, "claws"), m.clicks.walk(FIGHTER_CAVE));
  yield* m.waitUntil(() => sameTile(m.me.position, FIGHTER_CAVE) || untagged() !== undefined);
  yield* fightUntil(LEAVE_THE_FIGHTERS, FIGHTER_CAVE);
}

/**
 * Tags the 6s ranger, kills fighters in the west, then dark bows the 42s ranger from out of the healers' sight. Gives
 * the 48s another target beside the healer player, and extends the wave as needed.
 */
export default attackerScript({
  id: "w6-60s-main",
  name: "60s main",
  role: "attacker",
  waves: [6],
  formats: ["DuoAtt"],
  *run(m) {
    m.keepCalling();
    yield* takeArrows(m, RUN_UP_WEST_START);
    yield* runUpWest(m, FIGHTER_SIDE);
    yield* tagSixesRanger(m);
    yield* killFighters(m);
    yield* m.send(m.clicks.walk(WAITING_TILE));
    yield* darkBowLast(m, "ranger", LAST_RANGER_SPAWN);
    yield* finishWave(m);
  },
});
