import {
  chebyshev,
  teammateScript,
  tile,
  type CombatNpcView,
  type PlayerApi,
  type ScriptSteps,
  type Tile,
} from "ba-sim";
import {
  bowFor,
  clawsBefore,
  fightCombatNpcs,
  fightOne,
  guessOrder,
  heardStyle,
  livingCombatNpc,
  shootDuringStall,
  spawnedFrom,
  switchTo,
  tagWithBow,
  takeArrows,
  waitForEggToTell,
  withinClickRange,
  type FightPlan,
} from "ba-sim/strats";
import { EAST_LAUNCHER, RUN_UP_WEST_START } from "ba-sim/tiles";

// the run-up's turn north, which doesn't wait to reach the run-up tile
const RUN_UP_TURN = 5.4;
// far west beside the ranger spawn, as far west as the attackers reasonably get during the first call (user)
const BY_THE_RANGERS = tile(16, 45);
// the last shot before the 30.0 spawns, which leaves the bow ready for them
const LAST_SHOT_BEFORE_THE_CHANGE = 29.4;
const THIRTY_SECOND = 30.0;
// an attack clicked at 30.0 answers the old call or the new one by PID, so the 2a guesses a tick later (user)
const SECOND_GUESS = 30.6;
const LAST_SPAWN = 42.0;
const TICK = 0.6;
// 1 east of the ranger spawn, where the 2a specs the 42s ranger and leaves straight for the cannon (user), reached by
// its spawn
const EAST_OF_RANGER_SPAWN = tile(19, 45);
const TO_THE_LAST_RANGER = 40.8;
// once the main leaves its spots for the lure, what's this close to them goes first, so they cape on time (user). Rangers
// hit from range, so it reaches past their range, and the 2a keeps a target until it's well clear of the main
const MAIN_LEFT_X = 28;
const NEAR_THE_MAIN = 10;
const CLEAR_OF_THE_MAIN = 12;
const CLEARLY_CLOSER = 2;
// the 42s healer spawns then, and until then the 2a shoots from out of the healer spawn's sight (user)
const FORTY_TWO_SECOND_SPAWN = 42.0;
// short of bow range, so the spot reaches a target that steps away
const SPOT_RANGE = 8;
// the 2a claw specs the 36s and 42s rangers (user)
const SPECCED_FROM = 36.0;

const specced = (npc: CombatNpcView) => npc.kind === "ranger" && spawnedFrom(npc, SPECCED_FROM);

// the living ranger that spawned at 42.0
function lastRanger(a: PlayerApi): CombatNpcView | undefined {
  return a.game.combatNpcs.find((npc) => npc.kind === "ranger" && !npc.dying && spawnedFrom(npc, LAST_SPAWN));
}

function nothingLeftToKill(a: PlayerApi): boolean {
  return a.time >= LAST_SPAWN && a.game.combatNpcs.every(({ dying }) => dying);
}

// a fighter or ranger lured onto or near the main once they've left for the lure
function nearTheMain(a: PlayerApi): CombatNpcView | undefined {
  const main = a.game.players("attacker").find(({ name }) => name === "main attacker");
  if (main === undefined || main.position.x < MAIN_LEFT_X) {
    return undefined;
  }
  return a.game.combatNpcs
    .filter((npc) => !npc.dying && chebyshev(npc.position, main.position) <= NEAR_THE_MAIN)
    .sort((p, q) => chebyshev(p.position, main.position) - chebyshev(q.position, main.position))[0];
}

// whether the npc is alive, still close enough to the main to keep at it, and no other is clearly closer to them
function stillOnTheMain(a: PlayerApi, { kind, id }: CombatNpcView): boolean {
  const main = a.game.players("attacker").find(({ name }) => name === "main attacker");
  const npc = a.game.combatNpcs.find((other) => other.kind === kind && other.id === id && !other.dying);
  if (main === undefined || npc === undefined) {
    return false;
  }
  const distance = chebyshev(npc.position, main.position);
  const nearest = nearTheMain(a);
  const closer = nearest !== undefined && chebyshev(nearest.position, main.position) + CLEARLY_CLOSER <= distance;
  return distance <= CLEAR_OF_THE_MAIN && !closer;
}

// before the 42s spawns, the nearest tile in reach of the npc that the healer spawn can't see
function unseenSpotFor(a: PlayerApi, npc: CombatNpcView): Tile | undefined {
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

// Kills what's near the main, shooting from out of the healer spawn's sight before 42.0 (user). Returns once nothing is
// near them.
function* protectTheMain(a: PlayerApi, done: () => boolean): ScriptSteps {
  for (let npc = nearTheMain(a); npc !== undefined && !done(); npc = nearTheMain(a)) {
    const spot = unseenSpotFor(a, npc);
    if (spot !== undefined && chebyshev(a.me.position, spot) > 0) {
      yield* a.walkTo(spot);
    }
    const target = npc;
    yield* fightOne(a, target, {
      loadout: bowFor(a, target),
      done: () => done() || !stillOnTheMain(a, target),
      ...(spot === undefined ? {} : { kiteTo: spot }),
    });
  }
}

// fights by the plan, turning to what's near the main whenever something is
function* fightAndProtect(a: PlayerApi, plan: FightPlan, done: () => boolean): ScriptSteps {
  while (!done()) {
    yield* protectTheMain(a, done);
    yield* fightCombatNpcs(a, { ...plan, done: () => done() || nearTheMain(a) !== undefined });
  }
}

function thirtySecond(a: PlayerApi, kind: "fighter" | "ranger"): CombatNpcView | undefined {
  return a.game.combatNpcs.find((npc) => npc.kind === kind && !npc.dying && spawnedFrom(npc, THIRTY_SECOND));
}

// rangers first, back beside their spawn between bow attacks, and the melee switch for the specs
function rangersFirst(a: PlayerApi, done: () => boolean, chase = true): FightPlan {
  return {
    prefer: "ranger",
    loadout: (npc) => (specced(npc) ? "claws" : bowFor(a, npc)),
    spec: specced,
    specFirst: true,
    ready: clawsBefore(a, [SPECCED_FROM, LAST_SPAWN]),
    home: BY_THE_RANGERS,
    kiteTo: BY_THE_RANGERS,
    chase,
    done,
  };
}

// what's left after the 42s ranger, rangers first, without walking back between attacks
function cleanUp(a: PlayerApi): FightPlan {
  return {
    prefer: "ranger",
    loadout: (npc) => (specced(npc) ? "claws" : bowFor(a, npc)),
    spec: specced,
    specFirst: true,
  };
}

// A main shrinking at 30.0 holds the call, so the 2a tags the 30s fighter to keep it from wandering, then the 30s ranger
// (user). Otherwise the 2a tags the 30s ranger at 30.6 with the second guess at the new call, which the main guesses
// first.
function* tagTheThirtySeconds(a: PlayerApi): ScriptSteps {
  const firstCall = heardStyle(a);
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

/**
 * Runs up to beside the ranger spawn and focuses rangers there. Tags a 30s spawn across the call change, claw specs the
 * 36s ranger, and the 42s from 1 east of its spawn. Once the main leaves for the lure, the 2a cleans up, killing what's
 * near the main first, from out of the healer spawn's sight before 42.0. Then it runs to the east cannon to shoot during
 * the cape, late if the cleanup takes long.
 */
export default teammateScript({
  id: "w6-57s-second-attacker",
  name: "57s 2nd attacker",
  role: "attacker",
  waves: [6],
  *run(a) {
    a.keepCalling();
    yield* takeArrows(a);
    yield* a.startWalking(RUN_UP_WEST_START);
    yield* a.waitUntilTime(RUN_UP_TURN);
    yield* a.startWalking(BY_THE_RANGERS);
    yield* a.waitUntil(() => withinClickRange(a, livingCombatNpc(a, "ranger", 1)));
    // only what's in bow range during the first call, so the 2a stays west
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
    // what's near the main still goes before the 42s ranger
    yield* protectTheMain(a, () => false);
    yield* a.send(...switchTo(a, "claws"), a.clicks.walk(EAST_OF_RANGER_SPAWN));
    // the 42s ranger, specced on its spawn, then whatever is left, near the main first
    yield* a.waitUntil(() => lastRanger(a) !== undefined || a.time >= LAST_SPAWN + TICK / 2, Infinity);
    const last = lastRanger(a);
    if (last !== undefined) {
      yield* fightOne(a, last, { loadout: "claws", spec: true });
    }
    yield* fightAndProtect(a, cleanUp(a), () => nothingLeftToKill(a));
    yield* a.send(a.clicks.openLauncher(EAST_LAUNCHER));
    yield* shootDuringStall(a, EAST_LAUNCHER);
    // anything spawned late still has to die for the wave to end
    yield* fightCombatNpcs(a, { chase: true });
  },
});
