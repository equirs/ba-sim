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
import { luredOntoRole, spawnedAt, ticksToKillHealers, likelyTarget } from "ba-sim/utils/penance";
import {
  dyingRunnersDieWithin,
  guaranteedInterface,
  holdWaveEndCheck,
  lobbyWalk,
  runnersDeathTick,
  heldCapes,
} from "ba-sim/utils/wave-end";
import { runnerShotCalled } from "ba-sim/presets";
import { EAST_OF_TRAP, FIGHTER_CAVE, MAIN_FAR_WEST, RUN_UP_WEST_START } from "ba-sim/tiles";
import { STALL_TICKS } from "ba-sim/mechanics";

// by the fighter spawn, out of healer los
const FIGHTER_SIDE = tile(18, 44);
// out of healer spawn los, can dark bow the ranger spawn from here
const WAITING_TILE = tile(26, 38);
const LAST_RANGER_SPAWN = 42.0;
const FORTY_EIGHT_SPAWN = 48.0;

/**
 * Tag 6s ranger, kill fighters from the west, claw spec the 30s and 36s. Dark bow the 42s ranger from out of healer
 * los.
 * Stand by the healer's block to give the 48s another target, then extend the wave if needed.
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
    yield* m.startWalking(WAITING_TILE);
    yield* darkBowLast(m, "ranger", LAST_RANGER_SPAWN);
    yield* finishWave(m);
  },
});

// 6s ranger is in range a tick before the 6s fighter, so tag it first
function* tagSixesRanger(m: AttackerApi): ScriptSteps {
  yield* m.waitUntil(() => m.game.combatNpcs.some(({ kind }) => kind === "ranger"));
  const ranger = m.game.combatNpcs.find((npc) => npc.kind === "ranger" && !npc.dying);
  if (ranger !== undefined) {
    yield* attackOnce(m, ranger, { loadout: "bow" });
  }
}

const SPECCED_SPAWNS = [30.0, 36.0];
const TO_THE_CAVE = 34.8;
const LEAVE_THE_FIGHTERS = 37.2;
const isSpecced = (npc: CombatNpcView) => npc.kind === "fighter" && SPECCED_SPAWNS.some((at) => spawnedAt(npc, at));
// claws for specs, venator if it bounces, otherwise bow
const loadoutFor = (m: AttackerApi) => (npc: CombatNpcView) => (isSpecced(npc) ? "claws" : bowFor(m, npc));

/**
 * Bow tag each fighter as it spawns to bring it over to the rangers. Fight the nearest between spawns, moving toward
 * the west edge. Claw spec the 30s and 36s.
 */
function* killFighters(m: AttackerApi): ScriptSteps {
  const tagged = new Set<number>();
  const untagged = () => m.game.combatNpcs.find((npc) => npc.kind === "fighter" && !npc.dying && !tagged.has(npc.id));
  const fightUntil = function* (until: number, home: typeof FIGHTER_SIDE, kiteTo?: typeof MAIN_FAR_WEST): ScriptSteps {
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
  yield* fightUntil(TO_THE_CAVE, FIGHTER_SIDE, MAIN_FAR_WEST);
  yield* m.send(...switchTo(m, "claws"), m.clicks.walk(FIGHTER_CAVE));
  yield* m.waitUntil(() => sameTile(m.me.position, FIGHTER_CAVE) || untagged() !== undefined);
  yield* fightUntil(LEAVE_THE_FIGHTERS, FIGHTER_CAVE);
}

// walk in and claw spec a fresh fighter if it's this close, instead of tagging it
const SPEC_REACH = 4;

// spec right away if a specced fighter spawns next to you (36s at the cave). bow tag any others, spec the 30s once
// you're fighting it
function* tagFresh(m: AttackerApi, fresh: CombatNpcView): ScriptSteps {
  const beside = chebyshev(m.me.position, fresh.position) <= SPEC_REACH;
  yield* isSpecced(fresh) && beside
    ? attackOnce(m, fresh, { loadout: "claws", spec: true })
    : attackOnce(m, fresh, { loadout: () => bowFor(m, fresh) });
}

// sw of the healer's block, hems in a 48s that's on them
const HEMMING_TILE = tile(45, 40);

// decide at 58.8 whether to stall over the 60.0 check
function* finishWave(m: AttackerApi): ScriptSteps {
  const spot = yield* takeBlockSpot(m);
  if (sameTile(spot, HEMMING_TILE)) {
    yield* pinFortyEight(m);
  }
  yield* fightFromTheBlock(m, sameTile(spot, HEMMING_TILE) ? m.me.position : spot);
  yield* extendWave(m);
}

const fortyEight = (m: AttackerApi) => m.game.healers.find(({ spawnedOn }) => spawnedOn >= waveTick(FORTY_EIGHT_SPAWN));

// next to the healer's block tile, get here as the 48s spawns
const BESIDE_BLOCK = tile(46, 38);
// on the way to the block, watch who the 48s targets
const ROUTE_START = tile(38, 36);
const LOOKOUT = tile(46, 36);
// 1w of the healer, so you don't phase through them on the way to the hemming tile
const HEMMING_APPROACH = tile(45, 38);
const HEMMING_CLICK = 50.4;

// Walk toward the block until the 48s has a target. If it's on the healer, hem it in from 50.4 to limit where it walks.
// Path west of the healer, never over them.
// Returns your spot by the block.
function* takeBlockSpot(m: AttackerApi): ScriptSteps<Tile> {
  yield* m.walkTo(ROUTE_START);
  yield* m.startWalking(LOOKOUT);
  const picked = () => {
    const healer = fortyEight(m);
    return healer !== undefined && likelyTarget(m, healer) !== null;
  };
  yield* m.waitUntil(() => picked() || m.time >= HEMMING_CLICK);
  const healer = fortyEight(m);
  const onHealer = healer !== undefined && luredOntoRole(m, healer, "healer");
  if (!onHealer) {
    yield* m.startWalking(BESIDE_BLOCK);
    return BESIDE_BLOCK;
  }
  m.note("hemmed in the 48s");
  yield* m.walkTo(HEMMING_APPROACH);
  yield* m.waitUntilTime(HEMMING_CLICK);
  yield* m.startWalking(HEMMING_TILE);
  return HEMMING_TILE;
}

// leaves enough time to pick a stall at 58.8
const LAST_ATTACK = 57.6;

// if the 48s bounces off the healer, pin it against a wall or the healer
function* pinFortyEight(m: AttackerApi): ScriptSteps {
  yield* m.waitUntil(() => sameTile(m.me.position, HEMMING_TILE) || m.time >= LAST_ATTACK);
  for (let healer = fortyEight(m); healer !== undefined && !healer.dying; healer = fortyEight(m)) {
    if (m.time >= LAST_ATTACK - TICK / 2) {
      return;
    }
    const spot = pinningTile(m, healer);
    if (!sameTile(spot, m.me.position) && !sameTile(spot, m.me.destination ?? m.me.position)) {
      yield* m.startWalking(spot);
    } else if (!(yield* bowFromSpot(m, m.me.position))) {
      yield* m.wait();
    }
  }
}

// anything that survived the west follows you east, e.g. a 36s fighter that lived through its spec. bow it from beside
// the block, walk back after each shot
function* fightFromTheBlock(m: AttackerApi, spot: Tile): ScriptSteps {
  yield* m.waitUntil(() => sameTile(m.me.position, spot) || m.time >= LAST_ATTACK);
  while (m.time < LAST_ATTACK - TICK / 2) {
    if (!(yield* bowFromSpot(m, spot))) {
      yield* m.wait();
    }
  }
}

// a tick to equip a cape and a tick to click it
const ASSESS_TIME = 58.8;
// stalls to use at 60.0 to hold the call change, shortest first. stack interfaces after to hold the check
const SHORT_STALLS: readonly StallName[] = ["mind-shield", "commorb", "shrink"];

/**
 * If the wave won't end by 60.0, pick a stall at 58.8 to push back the check. Equip the cape at 59.4, click it at 60.0,
 * then hold the check until the last death.
 * Call the earliest end, e.g. "61.8". If the wave does end on 60.0, end it with movement.
 */
function* extendWave(m: AttackerApi): ScriptSteps {
  yield* m.waitUntilTime(ASSESS_TIME);
  const stall = chooseStall(m);
  // short stalls don't need a cape, so take another look a tick later
  const short = stall === undefined || SHORT_STALLS.includes(stall);
  if (short) {
    yield* m.wait();
  } else {
    yield* m.wearForStall(stall);
    yield* m.waitUntilTime(ASSESS_TIME + TICK);
  }
  yield* stallAndHold(m, short ? chooseStall(m) : stall);
}

// wave end check you're deciding on
const FIRST_CHECK_TICK = 100;
// healers that outlive a shrink need a cape, holds the call until healer's food is used up
const LONGEST_CAPE_TICKS = 15;

// Shortest stall that holds the call until the last food lands and runners die, or none if note and tablet are enough.
// If healers outlive a shrink, cape over the call change.
function chooseStall(m: AttackerApi): StallName | undefined {
  const healersDie = healerDeaths(m);
  if (healersDie <= FIRST_CHECK_TICK && runnerShotCalled(m)) {
    return shotRunnerStall(m);
  }
  const runnersDie = runnerDeaths(m);
  const short = shortStalls(m);
  const capes = heldCapes(m).filter((name) => STALL_TICKS[name] <= LONGEST_CAPE_TICKS);
  const longestShort = Math.max(0, ...short.map((name) => STALL_TICKS[name]));
  if (healersDie - FIRST_CHECK_TICK > longestShort && capes.length > 0) {
    return covering(capes, healersDie - FIRST_CHECK_TICK);
  }
  const needed = Math.max(healersDie, runnersDie) - FIRST_CHECK_TICK;
  return needed < 1 ? undefined : (covering(short, needed) ?? capes[0]);
}

// tick you expect the last healer to die on, 0 if none are left
function healerDeaths(m: AttackerApi): number {
  return m.game.healers.some((healer) => !healer.dying) ? m.game.tick + ticksToKillHealers(m) : 0;
}

// A call change breaks note and tablet, so a shot runner that dies after the check needs a stall over it. If no reds
// are in the air yet, it won't die in time for any stall.
function shotRunnerStall(m: AttackerApi): StallName | undefined {
  const runnersDie = runnersDeathTick(m);
  if (runnersDie <= FIRST_CHECK_TICK || runnersDie === Infinity) {
    return undefined;
  }
  return covering(shortStalls(m), runnersDie - FIRST_CHECK_TICK);
}

// shortest stall that lasts long enough, otherwise the longest
function covering(stalls: readonly StallName[], ticks: number): StallName | undefined {
  return stalls.find((name) => STALL_TICKS[name] >= ticks) ?? stalls.at(-1);
}

// short stalls you have items for, e.g. no commorb in the default loadout
function shortStalls(m: AttackerApi): StallName[] {
  return SHORT_STALLS.filter((name) => m.me.canStall(name));
}

function runnerDeaths(m: AttackerApi): number {
  return m.game.runnersLeft > 0 ? multikillDeaths(m) : 0;
}

// runners die here (61.8) if def holds the multi until 57.0 and tells you
const HELD_MULTIKILL_DEATHS = 103;
// same but held until 60.0 (63.0), for a w last runner that spawned at 42.0 or later
const LATE_RUNNER_MULTIKILL_DEATHS = 105;
// "shoot runner" at 54.0: stack dies at 55.8, reds hit the stray ~7 ticks later, dies 2 ticks after
const SHOT_RUNNER_DEATHS = 103;
// 42.0
const LATE_RUNNER_SPAWN_TICK = 70;

function multikillDeaths(m: PlayerApi): number {
  if (runnerShotCalled(m)) {
    return SHOT_RUNNER_DEATHS;
  }
  const last = m.game.runner(m.game.runnersTotal);
  const lateAndWest =
    last !== undefined && last.spawnedOn >= LATE_RUNNER_SPAWN_TICK && last.freeMovements[0] === "west";
  return lateAndWest ? LATE_RUNNER_MULTIKILL_DEATHS : HELD_MULTIKILL_DEATHS;
}

function* stallAndHold(m: AttackerApi, stall: StallName | undefined): ScriptSteps {
  if (stall === undefined) {
    // Only need the lobby walk if the wave ends on 60.0. Wait until you've decided, caping while moving stalls a tick
    // longer.
    yield* m.send(lobbyWalk(m));
    yield* holdWaveEndCheck(m, runnersDieWithin);
  } else {
    const ends = FIRST_CHECK_TICK + STALL_TICKS[stall];
    m.note(`extended the wave by ${STALL_TICKS[stall]} ticks`);
    m.chat(typedTime(ends));
    // use the guaranteed interface with the stall if the last death looks later than it
    const outlasts = Math.max(healerDeaths(m), runnerDeaths(m)) > ends;
    yield* m.stall(stall, ...(outlasts ? guaranteedInterface(m) : []));
    yield* holdWaveEndCheck(m, runnersDieWithin);
  }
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
