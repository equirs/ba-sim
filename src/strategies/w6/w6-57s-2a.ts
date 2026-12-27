import { attackerScript, tile, type CombatNpcView, type AttackerApi, type ScriptSteps, type Tile } from "ba-sim";
import {
  bowFor,
  clawsBefore,
  fightCombatNpcs,
  fightOne,
  switchTo,
  tagWithBow,
  takeArrows,
  type FightPlan,
} from "ba-sim/utils/attacker";
import { chebyshev, TICK } from "ba-sim/utils/basics";
import { guessOrder, waitForEggToTell } from "ba-sim/utils/calls";
import { shootDuringStall, EAST_SIDE_CANNON, shootLeftovers } from "ba-sim/utils/cannon";
import { runUpWest } from "ba-sim/utils/movement";
import { livingCombatNpc, livingSpawnedFrom, spawnedFrom } from "ba-sim/utils/penance";
import { BY_THE_RANGER_SPAWN, EAST_LAUNCHER, RUN_UP_WEST_START, SECOND_FAR_WEST } from "ba-sim/tiles";

// last shot before the 30.0 spawns, any later and the bow isn't ready for them
const LAST_SHOT_BEFORE_THE_CHANGE = 29.4;
const LAST_SPAWN = 42.0;
const TO_THE_LAST_RANGER = 40.8;

/**
 * Camp beside the ranger spawn, rangers first. Tag a 30s spawn on the call change, claw spec 36s and 42s rangers.
 * Once main leaves for the lure, kill whatever's near them first, then clean up. Go to the east cannon to shoot during
 * the cape.
 */
export default attackerScript({
  id: "w6-57s-2a",
  name: "57s 2a",
  role: "attacker",
  waves: [6],
  formats: ["DuoAtt"],
  *run(a) {
    a.keepCalling();
    yield* takeArrows(a, RUN_UP_WEST_START);
    yield* runUpWest(a, SECOND_FAR_WEST);
    // only shoot what's in range during the first call, stay west
    yield* fightCombatNpcs(
      a,
      rangersFirst(a, () => a.time >= LAST_SHOT_BEFORE_THE_CHANGE, false),
    );
    yield* tagTheThirtySeconds(a);
    yield* fightAndProtect(
      a,
      rangersFirst(a, () => false),
      () => a.time >= TO_THE_LAST_RANGER,
    );
    // anything near the main still comes before the 42s ranger
    yield* protectTheMain(a, () => false);
    yield* a.send(...switchTo(a, "claws"), a.clicks.walk(BY_THE_RANGER_SPAWN));
    // spec the 42s ranger as it spawns, then clean up, nearest to the main first
    yield* a.waitUntil(() => lastRanger(a) !== undefined || a.time >= LAST_SPAWN + TICK / 2, Infinity);
    const last = lastRanger(a);
    if (last !== undefined) {
      yield* fightOne(a, last, { loadout: "claws", spec: true });
    }
    yield* fightAndProtect(a, cleanUp(a), () => nothingLeftToKill(a));
    yield* a.send(a.clicks.openLauncher(EAST_LAUNCHER));
    yield* shootDuringStall(a, EAST_LAUNCHER);
    yield* fightCombatNpcs(a, { chase: true });
    yield* shootLeftovers(a, EAST_SIDE_CANNON);
  },
});

// spec 36s and 42s rangers
const SPECCED_FROM = 36.0;
const specced = (npc: CombatNpcView) => npc.kind === "ranger" && spawnedFrom(npc, SPECCED_FROM);

// rangers first, back to the spawn between shots, melee switch for specs
function rangersFirst(a: AttackerApi, done: () => boolean, chase = true): FightPlan {
  return {
    prefer: "ranger",
    loadout: (npc) => (specced(npc) ? "claws" : bowFor(a, npc)),
    spec: specced,
    specFirst: true,
    ready: clawsBefore(a, [SPECCED_FROM, LAST_SPAWN]),
    home: SECOND_FAR_WEST,
    kiteTo: SECOND_FAR_WEST,
    chase,
    done,
  };
}

const THIRTY_SECOND = 30.0;
// a 30.0 attack hits on the old or new call depending on pid, so guess a tick later
const SECOND_GUESS = 30.6;

// If main shrinks at 30.0, tag the 30s fighter so it doesn't wander, then the 30s ranger. Otherwise main guesses the
// new call first and you guess with the 30s ranger at 30.6.
function* tagTheThirtySeconds(a: AttackerApi): ScriptSteps {
  const firstCall = a.heard;
  const mainShrinks = (yield* waitForEggToTell(a)) !== "blue-egg";
  if (mainShrinks) {
    yield* a.waitUntilTime(THIRTY_SECOND);
    for (const kind of ["fighter", "ranger"] as const) {
      const target = thirtySecond(a, kind);
      if (target !== undefined) {
        yield* tagWithBow(a, target);
      }
    }
    return;
  }
  yield* a.waitUntilTime(SECOND_GUESS);
  const ranger = thirtySecond(a, "ranger");
  if (ranger !== undefined) {
    yield* tagWithBow(a, ranger, firstCall === null ? undefined : guessOrder(firstCall)[1]);
  }
}

function thirtySecond(a: AttackerApi, kind: "fighter" | "ranger"): CombatNpcView | undefined {
  return livingSpawnedFrom(a, kind, THIRTY_SECOND);
}

// fight as usual, switch to anything near the main when it shows up
function* fightAndProtect(a: AttackerApi, plan: FightPlan, done: () => boolean): ScriptSteps {
  while (!done()) {
    yield* protectTheMain(a, done);
    yield* fightCombatNpcs(a, { ...plan, done: () => done() || nearTheMain(a) !== undefined });
  }
}

// Kill what's near the main. Stay out of healer spawn los before 42.0. Returns once nothing is near them.
function* protectTheMain(a: AttackerApi, done: () => boolean): ScriptSteps {
  for (let npc = nearTheMain(a); npc !== undefined && !done(); npc = nearTheMain(a)) {
    const spot = unseenSpotFor(a, npc);
    if (spot !== undefined && chebyshev(a.me.position, spot) > 0) {
      yield* a.walkTo(spot);
    }
    const target = npc;
    yield* fightOne(a, target, {
      loadout: () => bowFor(a, target),
      done: () => done() || !stillOnTheMain(a, target),
      ...(spot === undefined ? {} : { kiteTo: spot }),
    });
  }
}

// once main leaves for the lure, anything this close to them goes first so they can cape on time. reaches past ranger
// range
const MAIN_LEFT_X = 28;
const NEAR_THE_MAIN = 10;

// fighter or ranger on or near the main once they've left for the lure
function nearTheMain(a: AttackerApi): CombatNpcView | undefined {
  const main = a.game.players("attacker").find(({ name }) => name === "main attacker");
  if (main === undefined || main.position.x < MAIN_LEFT_X) {
    return undefined;
  }
  return a.game.combatNpcs
    .filter((npc) => !npc.dying && chebyshev(npc.position, main.position) <= NEAR_THE_MAIN)
    .sort((p, q) => chebyshev(p.position, main.position) - chebyshev(q.position, main.position))[0];
}

// 42s healer spawns here, stay out of healer spawn los until then
const FORTY_TWO_SECOND_SPAWN = 42.0;
// a bit short of bow range, in case the target steps away
const SPOT_RANGE = 8;

// before the 42s spawns, nearest tile in range that's out of healer spawn los
function unseenSpotFor(a: AttackerApi, npc: CombatNpcView): Tile | undefined {
  if (a.time >= FORTY_TWO_SECOND_SPAWN) {
    return undefined;
  }
  const spots: Tile[] = [];
  for (let dx = -SPOT_RANGE; dx <= SPOT_RANGE; dx++) {
    for (let dy = -SPOT_RANGE; dy <= SPOT_RANGE; dy++) {
      const spot = tile(npc.position.x + dx, npc.position.y + dy);
      if (a.game.isWalkable(spot) && !a.game.healerSpawnCanSee(spot)) {
        spots.push(spot);
      }
    }
  }
  return spots.sort((p, q) => chebyshev(p, a.me.position) - chebyshev(q, a.me.position))[0];
}

// keep attacking until it's this far from the main
const CLEAR_OF_THE_MAIN = 12;
const CLEARLY_CLOSER = 2;

// still alive, still near the main, and nothing else is clearly closer to them
function stillOnTheMain(a: AttackerApi, { kind, id }: CombatNpcView): boolean {
  const main = a.game.players("attacker").find(({ name }) => name === "main attacker");
  const npc = livingCombatNpc(a, kind, id);
  if (main === undefined || npc === undefined) {
    return false;
  }
  const distance = chebyshev(npc.position, main.position);
  const nearest = nearTheMain(a);
  const closer = nearest !== undefined && chebyshev(nearest.position, main.position) + CLEARLY_CLOSER <= distance;
  return distance <= CLEAR_OF_THE_MAIN && !closer;
}

// living ranger that spawned at 42.0
function lastRanger(a: AttackerApi): CombatNpcView | undefined {
  return livingSpawnedFrom(a, "ranger", LAST_SPAWN);
}

// rangers first, don't walk back between shots
function cleanUp(a: AttackerApi): FightPlan {
  return {
    prefer: "ranger",
    loadout: (npc) => (specced(npc) ? "claws" : bowFor(a, npc)),
    spec: specced,
    specFirst: true,
  };
}

function nothingLeftToKill(a: AttackerApi): boolean {
  return a.time >= LAST_SPAWN && a.game.combatNpcs.every(({ dying }) => dying);
}
