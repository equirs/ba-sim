import { attackerScript, tile, type AttackStyle, type CombatNpcView, type AttackerApi, type ScriptSteps } from "ba-sim";
import {
  drinkPotions,
  fightCombatNpcs,
  fightOne,
  meleeThenBlowpipe,
  swingsOffCallChange,
  switchTo,
  tag,
} from "ba-sim/utils/attacker";
import { chebyshev, TICK } from "ba-sim/utils/basics";
import { guessOrder, heardChat, readCallFromGuesses, styleReader, waitForEggToTell } from "ba-sim/utils/calls";
import { livingCombatNpc, spawnedAt } from "ba-sim/utils/penance";
import { endWithLobbyWalk } from "ba-sim/utils/wave-end";
import { defenderLateToWestCannon } from "ba-sim/presets";
import { RUN_UP_WEST_START, WEST_MOVEMENT_END } from "ba-sim/tiles";
import { SPAWN_INTERVAL_TICKS } from "ba-sim/mechanics";

/** Which fighters the main has hit, and how many spawned. */
interface Fighters {
  readonly hit: Set<number>;
  spawned: number;
}

/**
 * Skip arrows, run up west side. Blowpipe tag the 6s fighter, claw spec it and the 30s, claw the rest as they spawn.
 * Leave rangers to the 2a.
 * On red, guess the 30.0 call. On green/blue, block a w 24s runner. On green, shrink at 36.0 if coll calls 1 red.
 */
export default attackerScript({
  id: "w3-earlies-main",
  name: "Earlies main",
  role: "attacker",
  waves: [3],
  formats: ["DuoAtt"],
  *run(m) {
    m.keepCalling();
    const { firstCall, egg } = yield* drinkPotions(m, runUp(m));
    const fighters: Fighters = { hit: new Set(), spawned: 0 };
    if (egg === "red-egg") {
      yield* guessCall(m, fighters, firstCall);
    } else {
      yield* blockAndFight(m, fighters, egg === "green-egg");
    }
  },
});

// south of the fighter spawn, claws reach from here on the spawn tick
const SPAWN_SIDE = tile(24, 46);

// run up in melee gear, switch to blowpipe for the tag. returns the first call and first egg
function* runUp(m: AttackerApi) {
  yield* m.send(...switchTo(m, "claws", null), m.clicks.walk(RUN_UP_WEST_START));
  const firstCall = yield* m.hearCall();
  yield* meleeThenBlowpipe(m, firstCall);
  const egg = yield* waitForEggToTell(m);
  yield* m.waitUntil(() => m.me.position.x <= 26);
  yield* m.startWalking(SPAWN_SIDE);
  return { firstCall, egg };
}

// call change. main guesses first, 2a a tick later
const MAIN_GUESS = 30.0;
const SECOND_GUESS = 30.6;
const END_CHECK = 42.0;
// wave ends on the 42.0 check, start the lobby walk before it
const LOBBY_WALK = { plannedEnd: END_CHECK };

function* guessCall(m: AttackerApi, fighters: Fighters, firstCall: AttackStyle): ScriptSteps {
  yield* helpWithSixesRanger(m, fighters, () => firstCall);
  yield* fightFighters(
    m,
    fighters,
    () => m.time >= MAIN_GUESS,
    () => firstCall,
  );
  const [main, second] = m.game.players("attacker");
  const guesses = [
    { by: main!.slot, clickedAt: MAIN_GUESS },
    { by: second!.slot, clickedAt: SECOND_GUESS },
  ];
  const call = readCallFromGuesses(m, firstCall, guesses);
  const [guess] = guessOrder(firstCall);
  const target = livingFighters(m).find((npc) => spawnedAt(npc, MAIN_GUESS)) ?? nearest(m, livingFighters(m));
  if (target !== undefined) {
    fighters.hit.add(target.id);
    const guessing = { call: () => call() ?? guess!, done: () => call() !== null, holdOverCallChange: false };
    yield* fightOne(m, target, { loadout: "claws", ...guessing });
  }
  yield* m.waitUntil(() => call() !== null, Infinity);
  m.note(`call ${call()}`);
  const called = () => call()!;
  yield* endWithLobbyWalk(
    m,
    fightFighters(m, fighters, () => false, called),
    LOBBY_WALK,
  );
}

// Guess the new call by clawing the 30s fighter as it spawns, 2a guesses a tick later. Splats then show the call.
// On red, coll needs the 6s ranger's reds, so help with that one after the 6s fighter dies.
function* helpWithSixesRanger(m: AttackerApi, fighters: Fighters, call: () => AttackStyle): ScriptSteps {
  const sixesDead = () => fighters.spawned >= 1 && !livingFighters(m).some((npc) => npc.id === 1);
  yield* fightFighters(m, fighters, sixesDead, call);
  const ranger = livingCombatNpc(m, "ranger", 1);
  if (ranger !== undefined) {
    yield* fightOne(m, ranger, { loadout: "claws", call });
  }
}

function livingFighters(m: AttackerApi): CombatNpcView[] {
  return m.game.combatNpcs.filter((npc) => npc.kind === "fighter" && !npc.dying);
}

const SPECCED_SPAWNS = [6.0, 30.0];
const isSpecced = (npc: CombatNpcView) => npc.kind === "fighter" && SPECCED_SPAWNS.some((at) => spawnedAt(npc, at));

/**
 * Claw each fighter on spawn, step aside, claw the nearest one between spawns. Help with rangers once fighters are
 * done.
 * After a call change, wait for the coll's call unless one is given. A bad guess costs more than waiting.
 */
function* fightFighters(
  m: AttackerApi,
  fighters: Fighters,
  done: () => boolean,
  call?: () => AttackStyle,
): ScriptSteps {
  const style = call === undefined ? {} : { call };
  const callNow = yield* styleReader(m, call);
  const awaitingCall = () => call === undefined && m.heard === null;
  while (!done()) {
    const fresh = unhit(m, fighters);
    if (fresh !== undefined) {
      yield* awaitingCall() ? m.wait() : hitFresh(m, fresh, fighters, callNow());
      continue;
    }
    const target = nearest(m, livingFighters(m));
    if (target === undefined && fighters.spawned >= m.game.fightersTotal) {
      yield* fightCombatNpcs(m, { loadout: () => "claws", done, ...style });
      return;
    }
    if (target === undefined || waitsForSpawn(m, fighters)) {
      const there = chebyshev(m.me.position, SPAWN_SIDE) === 0;
      yield* there && m.me.idle ? m.wait() : m.startWalking(SPAWN_SIDE);
      continue;
    }
    const stop = () => done() || unhit(m, fighters) !== undefined || waitsForSpawn(m, fighters);
    yield* fightOne(m, target, { loadout: "claws", spec: isSpecced(target), done: stop, ...style });
  }
}

function unhit(m: AttackerApi, fighters: Fighters): CombatNpcView | undefined {
  const ids = m.game.combatNpcs.filter((npc) => npc.kind === "fighter").map((npc) => npc.id);
  fighters.spawned = Math.max(fighters.spawned, ...ids);
  return livingFighters(m).find((npc) => !fighters.hit.has(npc.id));
}

// blowpipe the 6s fighter, claw the rest. wait for the new call if the swing would go off on a call change
function* hitFresh(m: AttackerApi, npc: CombatNpcView, fighters: Fighters, style: AttackStyle): ScriptSteps {
  if (npc.id === 1) {
    yield* tagSixes(m, npc, fighters);
  } else if (swingsOffCallChange(m)) {
    yield* hitAtSpawn(m, npc, fighters, style);
  } else {
    yield* m.wait();
  }
}

// tag the 6s fighter with blowpipe from range, step aside if it's close
function* tagSixes(m: AttackerApi, npc: CombatNpcView, fighters: Fighters): ScriptSteps {
  fighters.hit.add(npc.id);
  yield* tag(m, npc);
  if (chebyshev(m.me.position, npc.position) <= 2) {
    yield* stepAside(m);
  }
}

// step 2sw off the fighter so 2a can left-click it
function* stepAside(m: AttackerApi): ScriptSteps {
  const { x, y } = m.me.position;
  const aside = [tile(x - 2, y - 2), tile(x - 1, y - 1)].find((spot) => m.game.isWalkable(spot));
  if (aside !== undefined) {
    yield* m.startWalking(aside);
  }
}

// step aside anyway if the swing takes longer than this
const SWING_WAIT = 3;

// claw the fighter as it spawns, step aside after. the 30s gets the spec right away
function* hitAtSpawn(m: AttackerApi, npc: CombatNpcView, fighters: Fighters, style: AttackStyle): ScriptSteps {
  fighters.hit.add(npc.id);
  const readyBefore = m.me.attackReadyOn;
  const swung = () => m.me.attackReadyOn !== readyBefore;
  if (isSpecced(npc)) {
    yield* fightOne(m, npc, { loadout: "claws", spec: true, call: () => style, done: swung });
  } else {
    yield* m.send(...switchTo(m, "claws", style), m.clicks.attack(npc));
    yield* m.waitUntil(swung, SWING_WAIT);
  }
  yield* stepAside(m);
}

function nearest(m: AttackerApi, npcs: CombatNpcView[]): CombatNpcView | undefined {
  return [...npcs].sort((p, q) => chebyshev(p.position, m.me.position) - chebyshev(q.position, m.me.position))[0];
}

// wait beside the spawn for the next fighter, leaving in time to get there and stand still a tick. keep swinging until
// then
function waitsForSpawn(m: AttackerApi, fighters: Fighters): boolean {
  if (fighters.spawned >= m.game.fightersTotal) {
    return false;
  }
  const spawnTick = (Math.floor(m.tick / SPAWN_INTERVAL_TICKS) + 1) * SPAWN_INTERVAL_TICKS;
  const run = Math.ceil(chebyshev(m.me.position, SPAWN_SIDE) / 2) + 1;
  return spawnTick - m.tick <= run;
}

// green/blue: stand at the end of a w 24s runner's movement at 28.8
const BLOCK_AT = 28.8;
const BLOCKED_SPAWN = 24.0;
const SHRINK_AT = 36.0;
// def is on the west cannon tile by now if it can shoot at 36.0
const DEFENDER_CHECK = 34.8;

function* blockAndFight(m: AttackerApi, fighters: Fighters, green: boolean): ScriptSteps {
  const ticksToBlock = () => Math.ceil(chebyshev(WEST_MOVEMENT_END, m.me.position) / 2);
  yield* fightFighters(m, fighters, () => m.time + (ticksToBlock() + 2) * TICK >= BLOCK_AT);
  yield* m.startWalking(WEST_MOVEMENT_END);
  // only need to block if 24s runner is w, otherwise go back to fighters
  const movedElsewhere = () => {
    const [first] = m.game.runners.find((runner) => spawnedAt(runner, BLOCKED_SPAWN))?.freeMovements ?? [];
    return first !== undefined && first !== "west";
  };
  yield* m.waitUntil(() => m.time >= BLOCK_AT || movedElsewhere(), Infinity);
  if (!green) {
    yield* endWithLobbyWalk(
      m,
      fightFighters(m, fighters, () => false),
      LOBBY_WALK,
    );
    return;
  }
  yield* fightFighters(m, fighters, () => m.time >= DEFENDER_CHECK);
  // if def is late, so is the shot. shrink after it, and stall over the 42.0 check to give the 36s runner an extra tick
  // to die
  const late = defenderLateToWestCannon(m);
  const shrinkAt = late ? SHRINK_AT + TICK : SHRINK_AT;
  yield* fightFighters(m, fighters, () => m.time >= shrinkAt);
  // a shot during the shrink leaves its egg loaded, so 1 red can shoot twice
  if (collectorCalledOneRed(m)) {
    yield* m.stall("shrink");
  }
  if (late) {
    yield* fightFighters(m, fighters, () => m.time >= END_CHECK - TICK);
    if (m.me.canStall("mind-shield")) {
      yield* m.stall("mind-shield");
    } else {
      m.note("no mind shield for the late defender's stall");
    }
  }
  yield* endWithLobbyWalk(
    m,
    fightFighters(m, fighters, () => false),
    LOBBY_WALK,
  );
}

// coll calls this after converting, e.g. "1r"
function collectorCalledOneRed(m: AttackerApi): boolean {
  return heardChat(m, "1r", { role: "collector", channel: "friends" });
}
