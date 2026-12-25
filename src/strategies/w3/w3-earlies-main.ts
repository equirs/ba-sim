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

// south of the fighter spawn, where a claw swing reaches a fighter on its spawn tick
const SPAWN_SIDE = tile(24, 46);
// fighter spawn checks come every 10 ticks, and wave 3 has 5 fighters
const SPAWN_EVERY = 10;
const FIGHTERS = 5;
// the call change, when the main guesses first and the 2a a tick later
const MAIN_GUESS = 30.0;
const SECOND_GUESS = 30.6;
// green and blue: the main stands at the end of a west 24s runner's movement at 28.8
const BLOCK_AT = 28.8;
const BLOCKED_SPAWN = 24.0;
const SPECCED_SPAWNS = [6.0, 30.0];
const SHRINK_AT = 36.0;
// when the defender is on the west cannon tile if it shoots at 36.0
const DEFENDER_CHECK = 34.8;
const END_CHECK = 42.0;
// the wave ends on the 42.0 check, so the main walks into the lobby ahead of it
const LOBBY_WALK = { plannedEnd: END_CHECK };
// ticks the swing at a fresh fighter may take to go off before the main steps aside anyway
const SWING_WAIT = 3;

const isSpecced = (npc: CombatNpcView) => npc.kind === "fighter" && SPECCED_SPAWNS.some((at) => spawnedAt(npc, at));

/** What the main knows of the fighters: which it hit and how many spawned. */
interface Fighters {
  readonly hit: Set<number>;
  spawned: number;
}

function livingFighters(m: AttackerApi): CombatNpcView[] {
  return m.game.combatNpcs.filter((npc) => npc.kind === "fighter" && !npc.dying);
}

function nearest(m: AttackerApi, npcs: CombatNpcView[]): CombatNpcView | undefined {
  return [...npcs].sort((p, q) => chebyshev(p.position, m.me.position) - chebyshev(q.position, m.me.position))[0];
}

function unhit(m: AttackerApi, fighters: Fighters): CombatNpcView | undefined {
  const ids = m.game.combatNpcs.filter((npc) => npc.kind === "fighter").map((npc) => npc.id);
  fighters.spawned = Math.max(fighters.spawned, ...ids);
  return livingFighters(m).find((npc) => !fighters.hit.has(npc.id));
}

// waits beside the spawn for the next fighter, leaving in time for the run there plus a still tick. It keeps swinging
// until then, since a swing on cooldown costs less than a held one
function waitsForSpawn(m: AttackerApi, fighters: Fighters): boolean {
  if (fighters.spawned >= FIGHTERS) {
    return false;
  }
  const spawnTick = (Math.floor(m.tick / SPAWN_EVERY) + 1) * SPAWN_EVERY;
  const run = Math.ceil(chebyshev(m.me.position, SPAWN_SIDE) / 2) + 1;
  return spawnTick - m.tick <= run;
}

// steps 2 tiles south-west off the fighter, so it follows and the 2a can left-click it
function* stepAside(m: AttackerApi): ScriptSteps {
  const { x, y } = m.me.position;
  const aside = [tile(x - 2, y - 2), tile(x - 1, y - 1)].find((spot) => m.game.isWalkable(spot));
  if (aside !== undefined) {
    yield* m.send(m.clicks.walk(aside));
  }
}

// the 6s fighter: a blowpipe tag from range as the main runs up, with a step aside if it is close
function* tagSixes(m: AttackerApi, npc: CombatNpcView, fighters: Fighters): ScriptSteps {
  fighters.hit.add(npc.id);
  yield* tag(m, npc);
  if (chebyshev(m.me.position, npc.position) <= 2) {
    yield* stepAside(m);
  }
}

// a claw swing at a fighter on its spawn tick, then a step aside once it goes off. A specced spawn (the 30s) gets the
// spec on that swing, not a normal one first.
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

// the 6s fighter gets the blowpipe tag; a later one a claw swing, unless it would start on a call change tick, which
// waits for the new call
function* hitFresh(m: AttackerApi, npc: CombatNpcView, fighters: Fighters, style: AttackStyle): ScriptSteps {
  if (npc.id === 1) {
    yield* tagSixes(m, npc, fighters);
  } else if (swingsOffCallChange(m)) {
    yield* hitAtSpawn(m, npc, fighters, style);
  } else {
    yield* m.wait();
  }
}

/**
 * Claws each fighter on its spawn tick from beside the spawn, steps aside, and claws the nearest one between spawns.
 * Only the 6s fighter gets the blowpipe. Claw specs the 6s and 30s fighters. Helps with rangers once every fighter is
 * dead. Without a given call, a fresh fighter after a call change waits for the collector's call, since a guess costs
 * more than it saves when the collector calls.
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
    if (target === undefined && fighters.spawned >= FIGHTERS) {
      yield* fightCombatNpcs(m, { loadout: () => "claws", done, ...style });
      return;
    }
    if (target === undefined || waitsForSpawn(m, fighters)) {
      const there = chebyshev(m.me.position, SPAWN_SIDE) === 0;
      yield* there && m.me.idle ? m.wait() : m.send(m.clicks.walk(SPAWN_SIDE));
      continue;
    }
    const stop = () => done() || unhit(m, fighters) !== undefined || waitsForSpawn(m, fighters);
    yield* fightOne(m, target, { loadout: "claws", spec: isSpecced(target), done: stop, ...style });
  }
}

// guesses the new call with a claw swing at the 30s fighter as it spawns, and the 2a guesses a tick later. The splats
// then show the call. On red the coll needs the 6s ranger's reds, so the main claws it once the 6s fighter is dead. It
// helps with no other ranger.
function* helpWithSixesRanger(m: AttackerApi, fighters: Fighters, call: () => AttackStyle): ScriptSteps {
  const sixesDead = () => fighters.spawned >= 1 && !livingFighters(m).some((npc) => npc.id === 1);
  yield* fightFighters(m, fighters, sixesDead, call);
  const ranger = livingCombatNpc(m, "ranger", 1);
  if (ranger !== undefined) {
    yield* fightOne(m, ranger, { loadout: "claws", call });
  }
}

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

// the collector's call after converting, e.g. "1r", since players can't see what's loaded in the cannon
function collectorCalledOneRed(m: AttackerApi): boolean {
  return heardChat(m, "1r", { role: "collector", channel: "friends" });
}

// leaves the fight in time to stand on the end of a west 24s runner's movement at 28.8
function* blockAndFight(m: AttackerApi, fighters: Fighters, green: boolean): ScriptSteps {
  const ticksToBlock = () => Math.ceil(chebyshev(WEST_MOVEMENT_END, m.me.position) / 2);
  yield* fightFighters(m, fighters, () => m.time + (ticksToBlock() + 2) * TICK >= BLOCK_AT);
  yield* m.send(m.clicks.walk(WEST_MOVEMENT_END));
  // the block only matters for a west 24s runner, so another first movement sends the main back to the fighters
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
  // a late defender shoots a tick late: the shrink follows it, and a stall over the 42.0 check gives the 36s runner the
  // tick it dies late
  const late = defenderLateToWestCannon(m);
  const shrinkAt = late ? SHRINK_AT + TICK : SHRINK_AT;
  yield* fightFighters(m, fighters, () => m.time >= shrinkAt);
  // a shot during the shrink leaves its egg loaded, which gives a lone red a second shot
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

// Runs up in the melee gear, switches to the blowpipe for the tag and turns north. Returns the first call and the
// first egg.
function* runUp(m: AttackerApi) {
  yield* m.send(...switchTo(m, "claws", null), m.clicks.walk(RUN_UP_WEST_START));
  const firstCall = yield* m.hearCall();
  yield* meleeThenBlowpipe(m, firstCall);
  const egg = yield* waitForEggToTell(m);
  yield* m.waitUntil(() => m.me.position.x <= 26);
  yield* m.startWalking(SPAWN_SIDE);
  return { firstCall, egg };
}

/**
 * Skips arrows and runs up the west side, readying the melee gear, then the blowpipe. Tags the 6s fighter with the blowpipe, claws each later fighter on its spawn
 * tick and steps aside, and claw specs the 6s and 30s fighters, leaving rangers to the 2a. Red guesses the 30.0 call
 * with the 2a on the 30s fighter. Green and
 * blue stand on (31,47) at 28.8 to block a west 24s runner. Green shrinks at 36.0 when the collector calls 1 red.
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
