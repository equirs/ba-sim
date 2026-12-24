import { teammateScript, tile, type AttackStyle, type CombatNpcView, type PlayerApi, type ScriptSteps } from "ba-sim";
import { fightOne, swingsOffCallChange, switchTo, tagsFirst, takeArrows } from "ba-sim/utils/attacker";
import { chebyshev, waveTick } from "ba-sim/utils/basics";
import {
  guessOrder,
  hearStyle,
  heardStyle,
  readCallFromGuesses,
  styleReader,
  waitForEggToTell,
} from "ba-sim/utils/calls";
import { ownHitsKill, spawnedAt } from "ba-sim/utils/penance";
import { RANGER_SPAWN, RUN_UP_WEST_START } from "ba-sim/tiles";

// east of the ranger spawn, where the 2a shoots rangers as they spawn
const BESIDE_RANGER_SPAWN = tile(RANGER_SPAWN.x + 1, RANGER_SPAWN.y);
// the call change, when the main guesses first and the 2a a tick later
const MAIN_GUESS = 30.0;
const SECOND_GUESS = 30.6;
// the last shot before the guess that leaves the bow ready for it
const LAST_SHOT_BEFORE_GUESS = 29.4;
const SPECCED_SPAWNS = [30.0, 36.0];
// penance spawn checks come every 10 ticks, and wave 3 has 6 rangers
const SPAWN_EVERY = 10;
const RANGERS = 6;
// the 3rd age bow's ticks between shots
const SHOT_TICKS = 4;

const isClawSpecced = (npc: CombatNpcView) =>
  npc.kind === "ranger" && SPECCED_SPAWNS.some((seconds) => spawnedAt(npc, seconds));

// the main claw specs the 6s fighter and kills it quickly, so the 2a leaves it alone
const isSixesFighter = (npc: CombatNpcView) => npc.kind === "fighter" && npc.id === 1;

// In the first call the main finishes its fighters alone while a ranger is up or about to spawn. A shot at a fighter
// can go out on a fresh ranger's spawn tick instead, leaving that ranger alive past the call.
function leftToMain(a: PlayerApi, npc: CombatNpcView): boolean {
  return npc.kind === "fighter" && (isSixesFighter(npc) || (a.time < MAIN_GUESS && rangerUp(a)));
}

// A ranger alive in view, or the next one spawning before a shot now would be ready again. One whose first shot falls
// on or after the call change doesn't count, since that shot waits for the new call anyway.
function rangerUp(a: PlayerApi): boolean {
  const rangers = a.game.combatNpcs.filter(({ kind }) => kind === "ranger");
  const spawned = Math.max(0, ...rangers.map(({ id }) => id));
  const nextSpawn = (Math.floor(a.tick / SPAWN_EVERY) + 1) * SPAWN_EVERY;
  const spawnSoon = nextSpawn - a.tick <= SHOT_TICKS && nextSpawn + 1 < a.game.nextCallChange;
  return rangers.some(({ dying }) => !dying) || (spawned < RANGERS && spawnSoon);
}

// rangers first, nearest first, then fighters
function nextTarget(a: PlayerApi): CombatNpcView | undefined {
  const score = (npc: CombatNpcView) => (npc.kind === "ranger" ? 0 : 1000) + chebyshev(npc.position, a.me.position);
  return a.game.combatNpcs.filter((npc) => !npc.dying && !leftToMain(a, npc)).sort((p, q) => score(p) - score(q))[0];
}

// a fighter this far from both attackers has wandered off, e.g. after the defender at the cannon
const WANDER_RANGE = 4;
// ticks before the same wandering fighter is re-tagged, and the most the 2a walks to get it in range
const RETAG_TICKS = 6;
const RETAG_WALK_TICKS = 8;
const BOW_RANGE = 9;
// the venator bow's reach, and how far its arrows bounce from the npc they hit
const VENATOR_RANGE = 6;
const BOUNCE_RANGE = 2;

const sameNpc = (p: CombatNpcView, q: CombatNpcView) => p.kind === q.kind && p.id === q.id;

/** What the 2a tracks of fighters to re-tag them: when it last did, and where each stood last tick. */
interface Retags {
  readonly on: Map<number, number>;
  lastX: Map<number, number>;
}

// a fighter off the main that is heading east while still in bow range, which is cheaper to tag now than to chase later
function driftingEast(a: PlayerApi, npc: CombatNpcView, retags: Retags): boolean {
  const [main] = a.game.players("attacker");
  const movedEast = npc.position.x > (retags.lastX.get(npc.id) ?? npc.position.x);
  const offMain = main === undefined || chebyshev(main.position, npc.position) > 1;
  return movedEast && offMain && chebyshev(a.me.position, npc.position) <= BOW_RANGE;
}

// A fighter with no target that wandered off both attackers, or is drifting east, not re-tagged lately. A hit lures it
// back, and only one with no target turns on the hitter.
function wanderingFighter(a: PlayerApi, retags: Retags): CombatNpcView | undefined {
  const attackers = a.game.players("attacker").map(({ position }) => position);
  return a.game.combatNpcs.find(
    (npc) =>
      npc.kind === "fighter" &&
      npc.target === null &&
      !npc.dying &&
      !isSixesFighter(npc) &&
      (attackers.every((at) => chebyshev(at, npc.position) > WANDER_RANGE) || driftingEast(a, npc, retags)) &&
      a.tick - (retags.on.get(npc.id) ?? -Infinity) >= RETAG_TICKS,
  );
}

// the highest hitpoints npc in the venator's reach with another next to it, whose arrows bounce for more damage than
// the 3rd age bow. Without a bounce, the venator is slower than the bow. Dying npcs and ones the 2a's own shots will
// kill don't count, since the bounce would be wasted on them.
function venatorTarget(a: PlayerApi): CombatNpcView | undefined {
  const living = a.game.combatNpcs.filter((npc) => !npc.dying && !ownHitsKill(a, npc));
  return living
    .filter((npc) => !leftToMain(a, npc) && chebyshev(npc.position, a.me.position) <= VENATOR_RANGE)
    .filter((npc) =>
      living.some((other) => !sameNpc(other, npc) && chebyshev(other.position, npc.position) <= BOUNCE_RANGE),
    )
    .sort((p, q) => q.hitpoints - p.hitpoints)[0];
}

// a ranger spawns next tick beside a living npc, so the venator wielded now hits the fresh spawn on its spawn tick and
// bounces onto the other
function bouncesOffNextSpawn(a: PlayerApi): boolean {
  const spawnTick = a.tick + 1;
  const spawned = Math.max(0, ...a.game.combatNpcs.filter(({ kind }) => kind === "ranger").map(({ id }) => id));
  const specced = SPECCED_SPAWNS.some((seconds) => waveTick(seconds) === spawnTick);
  return (
    spawnTick % SPAWN_EVERY === 0 &&
    spawned < RANGERS &&
    !specced &&
    // the click on the fresh spawn goes off a tick after it spawns
    a.me.attackReadyOn <= spawnTick + 1 &&
    chebyshev(a.me.position, RANGER_SPAWN) <= VENATOR_RANGE &&
    a.game.combatNpcs.some(
      (npc) => !npc.dying && !ownHitsKill(a, npc) && chebyshev(npc.position, RANGER_SPAWN) <= BOUNCE_RANGE,
    )
  );
}

// the shot when the bow is ready: re-tagging a wandering fighter, the venator into a group, or the bow at the target
function* shoot(a: PlayerApi, target: CombatNpcView, call: AttackStyle, retags: Retags): ScriptSteps {
  const wanderer = wanderingFighter(a, retags);
  if (wanderer !== undefined) {
    // walks into range if it must, and counts the re-tag once the shot leaves
    const readyBefore = a.me.attackReadyOn;
    yield* a.send(...switchTo(a, "bow", call), a.clicks.attack(wanderer));
    const gone = () => !a.game.combatNpcs.some((npc) => sameNpc(npc, wanderer) && !npc.dying);
    yield* a.waitUntil(() => a.me.attackReadyOn !== readyBefore || gone(), RETAG_WALK_TICKS);
    retags.on.set(wanderer.id, a.tick);
    return;
  }
  const grouped = venatorTarget(a);
  // a fresh target out of the bow's range gets the tagging bow's longer reach first
  const bow = tagsFirst(a, target) ? "tag-bow" : "bow";
  const [loadout, npc] = grouped === undefined ? ([bow, target] as const) : (["venator", grouped] as const);
  yield* a.send(...switchTo(a, loadout, call), a.clicks.attack(npc));
}

// claw specs the ranger, in the given call or else the one heard, which it waits for after a call change
function* specRanger(a: PlayerApi, ranger: CombatNpcView, done: () => boolean, call?: () => AttackStyle): ScriptSteps {
  yield* fightOne(a, ranger, { loadout: "claws", spec: true, done, ...(call === undefined ? {} : { call }) });
}

/**
 * Shoots rangers, then fighters, walking toward the ranger spawn between shots. Re-tags fighters that wander off and
 * uses the venator bow on groups. Claw specs the 30s and 36s rangers. Without a given call, it holds its attacks after
 * a call change until the collector calls, since a guess costs more than it saves when the collector calls.
 */
function* fightClosingIn(a: PlayerApi, done: () => boolean, given?: () => AttackStyle): ScriptSteps {
  const call = yield* styleReader(a, given);
  const awaitingCall = () => given === undefined && heardStyle(a) === null;
  const retags: Retags = { on: new Map(), lastX: new Map() };
  const fighterXs = () =>
    new Map(a.game.combatNpcs.filter(({ kind }) => kind === "fighter").map((npc) => [npc.id, npc.position.x]));
  while (!done()) {
    const xs = fighterXs();
    const target = nextTarget(a);
    const there = chebyshev(a.me.position, BESIDE_RANGER_SPAWN) === 0;
    if (target === undefined) {
      yield* there || !a.me.idle ? a.wait() : a.send(a.clicks.walk(BESIDE_RANGER_SPAWN));
    } else if (isClawSpecced(target)) {
      yield* specRanger(a, target, () => done() || nextTarget(a)?.id !== target.id, given);
    } else if (awaitingCall()) {
      yield* there ? a.wait() : a.send(a.clicks.walk(BESIDE_RANGER_SPAWN));
    } else if (bouncesOffNextSpawn(a)) {
      yield* a.send(...switchTo(a, "venator", call()));
    } else if (a.me.attackReadyOn <= a.tick + 1 && swingsOffCallChange(a)) {
      yield* shoot(a, target, call(), retags);
    } else {
      yield* there ? a.wait() : a.send(a.clicks.walk(BESIDE_RANGER_SPAWN));
    }
    retags.lastX = xs;
  }
}

// beside the ranger spawn by 30.0 with the guess arrows, shoots the 30s ranger at 30.6, then fights in the call the
// splats show. A wrong shot recoils on the 2a at 31.8, before it lands at 32.4.
function* guessCall(a: PlayerApi, firstCall: AttackStyle): ScriptSteps {
  yield* fightClosingIn(
    a,
    () => a.time >= LAST_SHOT_BEFORE_GUESS,
    () => firstCall,
  );
  yield* a.send(a.clicks.walk(BESIDE_RANGER_SPAWN));
  yield* a.waitUntilTime(MAIN_GUESS);
  const [main, second] = a.game.players("attacker");
  const guesses = [
    { by: main!.slot, clickedAt: MAIN_GUESS },
    { by: second!.slot, clickedAt: SECOND_GUESS },
  ];
  const call = readCallFromGuesses(a, firstCall, guesses);
  const guess = guessOrder(firstCall)[1]!;
  yield* a.send(...switchTo(a, "bow", guess));
  const target = a.game.combatNpcs.find((npc) => !npc.dying && isClawSpecced(npc)) ?? nextTarget(a);
  if (target !== undefined) {
    yield* a.send(a.clicks.attack(target));
  }
  yield* a.waitUntil(() => call() !== null, Infinity);
  a.note(`call ${call()}`);
  yield* fightClosingIn(
    a,
    () => false,
    () => call()!,
  );
}

/**
 * Takes arrows and runs up the west side, shooting rangers and then fighters while closing in on the ranger spawn.
 * Claw specs the 30s and 36s rangers. Red guesses the 30.0 call a tick after the main, shooting the 30s ranger with the
 * guess arrows from beside its spawn.
 */
export default teammateScript({
  id: "w3-earlies-2a",
  name: "Earlies 2a",
  role: "attacker",
  waves: [3],
  formats: ["DuoAtt"],
  *run(a) {
    // the 2a calls before taking arrows in earlies
    a.keepCalling({ firstCall: "asap" });
    yield* takeArrows(a, RUN_UP_WEST_START);
    const red = (yield* waitForEggToTell(a)) === "red-egg";
    const firstCall = yield* hearStyle(a);
    yield* a.waitUntil(() => a.me.position.x <= 26);
    yield* a.startWalking(BESIDE_RANGER_SPAWN);
    yield* red ? guessCall(a, firstCall) : fightClosingIn(a, () => false);
  },
});
