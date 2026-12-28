import { attackerScript, tile, type AttackStyle, type CombatNpcView, type AttackerApi, type ScriptSteps } from "ba-sim";
import { fightOne, swingsOffCallChange, switchTo, tagsFirst, takeArrows } from "ba-sim/utils/attacker";
import { chebyshev, waveTick } from "ba-sim/utils/basics";
import { guessOrder, readCallFromGuesses, styleReader, waitForEggToTell } from "ba-sim/utils/calls";
import { ownHitsKill, spawnedAt, likelyTarget } from "ba-sim/utils/penance";
import { RANGER_SPAWN, RUN_UP_WEST_START } from "ba-sim/tiles";
import { SPAWN_INTERVAL_TICKS, WEAPON_RANGES, BOUNCE_RANGE } from "ba-sim/mechanics";

// 1e of ranger spawn, shoot rangers as they spawn
const BESIDE_RANGER_SPAWN = tile(RANGER_SPAWN.x + 1, RANGER_SPAWN.y);

/**
 * Grab arrows, run up west side, move in on the ranger spawn as you shoot. Claw spec 30s and 36s rangers.
 * On red, guess the 30.0 call a tick after the main.
 */
export default attackerScript({
  id: "w3-earlies-2a",
  name: "Earlies 2a",
  role: "attacker",
  waves: [3],
  formats: ["DuoAtt"],
  *run(a) {
    // nice to have 2a call before taking arrows for earlies
    a.keepCalling({ firstCall: "asap" });
    yield* takeArrows(a, RUN_UP_WEST_START);
    const red = (yield* waitForEggToTell(a)) === "red-egg";
    const firstCall = yield* a.hearCall();
    yield* a.waitUntil(() => a.me.position.x <= 26);
    yield* a.startWalking(BESIDE_RANGER_SPAWN);
    yield* red ? guessCall(a, firstCall) : fightClosingIn(a, () => false);
  },
});

// call change. main guesses first, 2a a tick later
const MAIN_GUESS = 30.0;
const SECOND_GUESS = 30.6;
// last shot before the guess, any later and the bow isn't ready for it
const LAST_SHOT_BEFORE_GUESS = 29.4;
const SPECCED_SPAWNS = [30.0, 36.0];
const isClawSpecced = (npc: CombatNpcView) =>
  npc.kind === "ranger" && SPECCED_SPAWNS.some((seconds) => spawnedAt(npc, seconds));

// be at the ranger spawn by 30.0 with guess arrows, shoot 30s ranger at 30.6, then use the call the splats show. a
// wrong guess recoils at 31.8, before the hit shows at 32.4
function* guessCall(a: AttackerApi, firstCall: AttackStyle): ScriptSteps {
  yield* fightClosingIn(
    a,
    () => a.time >= LAST_SHOT_BEFORE_GUESS,
    () => firstCall,
  );
  yield* a.startWalking(BESIDE_RANGER_SPAWN);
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

/** For re-tagging fighters: when it last did, and where each stood last tick. */
interface Retags {
  readonly on: Map<number, number>;
  lastX: Map<number, number>;
}

/**
 * Shoot rangers, then fighters, moving toward the ranger spawn between shots. Re-tag fighters that wander off, venator
 * on groups.
 * After a call change, wait for the coll's call unless one is given. A bad guess costs more than waiting.
 */
function* fightClosingIn(a: AttackerApi, done: () => boolean, given?: () => AttackStyle): ScriptSteps {
  const call = yield* styleReader(a, given);
  const awaitingCall = () => given === undefined && a.heard === null;
  const retags: Retags = { on: new Map(), lastX: new Map() };
  const fighterXs = () =>
    new Map(a.game.combatNpcs.filter(({ kind }) => kind === "fighter").map((npc) => [npc.id, npc.position.x]));
  while (!done()) {
    const xs = fighterXs();
    const target = nextTarget(a);
    const there = chebyshev(a.me.position, BESIDE_RANGER_SPAWN) === 0;
    if (target === undefined) {
      yield* there || !a.me.idle ? a.wait() : a.startWalking(BESIDE_RANGER_SPAWN);
    } else if (isClawSpecced(target)) {
      yield* specRanger(a, target, () => done() || nextTarget(a)?.id !== target.id, given);
    } else if (awaitingCall()) {
      yield* there ? a.wait() : a.startWalking(BESIDE_RANGER_SPAWN);
    } else if (bouncesOffNextSpawn(a)) {
      yield* a.send(...switchTo(a, "venator", call()));
    } else if (a.me.attackReadyOn <= a.tick + 1 && swingsOffCallChange(a)) {
      yield* shoot(a, target, call(), retags);
    } else {
      yield* there ? a.wait() : a.startWalking(BESIDE_RANGER_SPAWN);
    }
    retags.lastX = xs;
  }
}

// nearest ranger first, then fighters
function nextTarget(a: AttackerApi): CombatNpcView | undefined {
  const score = (npc: CombatNpcView) => (npc.kind === "ranger" ? 0 : 1000) + chebyshev(npc.position, a.me.position);
  return a.game.combatNpcs.filter((npc) => !npc.dying && !leftToMain(a, npc)).sort((p, q) => score(p) - score(q))[0];
}

// main specs the 6s fighter, leave it alone
const isSixesFighter = (npc: CombatNpcView) => npc.kind === "fighter" && npc.id === 1;

// Leave fighters to the main in the first call if a ranger is up or about to spawn. Otherwise the bow may be on
// cooldown when the ranger spawns, and it can outlive the call.
function leftToMain(a: AttackerApi, npc: CombatNpcView): boolean {
  return npc.kind === "fighter" && (isSixesFighter(npc) || (a.time < MAIN_GUESS && rangerUp(a)));
}

// 3rd age bow attack speed
const SHOT_TICKS = 4;

// Whether a ranger is in view, or spawns before the bow would be ready again. Doesn't count if its first shot would
// land on or after the call change.
function rangerUp(a: AttackerApi): boolean {
  const rangers = a.game.combatNpcs.filter(({ kind }) => kind === "ranger");
  const spawned = Math.max(0, ...rangers.map(({ id }) => id));
  const nextSpawn = (Math.floor(a.tick / SPAWN_INTERVAL_TICKS) + 1) * SPAWN_INTERVAL_TICKS;
  const spawnSoon = nextSpawn - a.tick <= SHOT_TICKS && nextSpawn + 1 < a.game.nextCallChangeTick;
  return rangers.some(({ dying }) => !dying) || (spawned < a.game.rangersTotal && spawnSoon);
}

// claw spec the ranger, waiting for the call if it just changed
function* specRanger(
  a: AttackerApi,
  ranger: CombatNpcView,
  done: () => boolean,
  call?: () => AttackStyle,
): ScriptSteps {
  yield* fightOne(a, ranger, { loadout: "claws", spec: true, done, ...(call === undefined ? {} : { call }) });
}

// a ranger spawns next tick next to another npc, so wield the venator now to hit it on spawn and bounce
function bouncesOffNextSpawn(a: AttackerApi): boolean {
  const spawnTick = a.tick + 1;
  const spawned = Math.max(0, ...a.game.combatNpcs.filter(({ kind }) => kind === "ranger").map(({ id }) => id));
  const specced = SPECCED_SPAWNS.some((seconds) => waveTick(seconds) === spawnTick);
  return (
    spawnTick % SPAWN_INTERVAL_TICKS === 0 &&
    spawned < a.game.rangersTotal &&
    !specced &&
    // the click on a fresh spawn goes off a tick after it spawns
    a.me.attackReadyOn <= spawnTick + 1 &&
    chebyshev(a.me.position, RANGER_SPAWN) <= WEAPON_RANGES["venator-bow"] &&
    a.game.combatNpcs.some(
      (npc) => !npc.dying && !ownHitsKill(a, npc) && chebyshev(npc.position, RANGER_SPAWN) <= BOUNCE_RANGE,
    )
  );
}

const RETAG_WALK_TICKS = 8;

const sameNpc = (p: CombatNpcView, q: CombatNpcView) => p.kind === q.kind && p.id === q.id;

// re-tag a wandering fighter, venator a group, or bow the target
function* shoot(a: AttackerApi, target: CombatNpcView, call: AttackStyle, retags: Retags): ScriptSteps {
  const wanderer = wanderingFighter(a, retags);
  if (wanderer !== undefined) {
    // walks into range if needed, only counts as a re-tag once the shot goes off
    const readyBefore = a.me.attackReadyOn;
    yield* a.send(...switchTo(a, "bow", call), a.clicks.attack(wanderer));
    const gone = () => !a.game.combatNpcs.some((npc) => sameNpc(npc, wanderer) && !npc.dying);
    yield* a.waitUntil(() => a.me.attackReadyOn !== readyBefore || gone(), RETAG_WALK_TICKS);
    retags.on.set(wanderer.id, a.tick);
    return;
  }
  const grouped = venatorTarget(a);
  // use the tagging bow's extra range if a fresh target is too far
  const bow = tagsFirst(a, target) ? "tag-bow" : "bow";
  const [loadout, npc] = grouped === undefined ? ([bow, target] as const) : (["venator", grouped] as const);
  yield* a.send(...switchTo(a, loadout, call), a.clicks.attack(npc));
}

// a fighter this far from both attackers has wandered off, e.g. onto the def at the cannon
const WANDER_RANGE = 4;
// ticks between re-tags of the same fighter, and how far the 2a will walk for one
const RETAG_TICKS = 6;

// Untargeted fighter that wandered off or is drifting east, and wasn't re-tagged recently. Hitting it lures it back,
// only works if it has no target.
function wanderingFighter(a: AttackerApi, retags: Retags): CombatNpcView | undefined {
  const attackers = a.game.players("attacker").map(({ position }) => position);
  return a.game.combatNpcs.find(
    (npc) =>
      npc.kind === "fighter" &&
      likelyTarget(a, npc) === null &&
      !npc.dying &&
      !isSixesFighter(npc) &&
      (attackers.every((at) => chebyshev(at, npc.position) > WANDER_RANGE) || driftingEast(a, npc, retags)) &&
      a.tick - (retags.on.get(npc.id) ?? -Infinity) >= RETAG_TICKS,
  );
}

// heading east but still in bow range, cheaper to tag now than chase later
function driftingEast(a: AttackerApi, npc: CombatNpcView, retags: Retags): boolean {
  const [main] = a.game.players("attacker");
  const movedEast = npc.position.x > (retags.lastX.get(npc.id) ?? npc.position.x);
  const offMain = main === undefined || chebyshev(main.position, npc.position) > 1;
  return movedEast && offMain && chebyshev(a.me.position, npc.position) <= WEAPON_RANGES["3rd-age-bow"];
}

// Highest hp npc in venator range with another next to it, since the bounce beats the 3rd age bow. Slower without a
// bounce. Skip any that are dying or about to.
function venatorTarget(a: AttackerApi): CombatNpcView | undefined {
  const living = a.game.combatNpcs.filter((npc) => !npc.dying && !ownHitsKill(a, npc));
  return living
    .filter((npc) => !leftToMain(a, npc) && chebyshev(npc.position, a.me.position) <= WEAPON_RANGES["venator-bow"])
    .filter((npc) =>
      living.some((other) => !sameNpc(other, npc) && chebyshev(other.position, npc.position) <= BOUNCE_RANGE),
    )
    .sort((p, q) => q.hitpoints - p.hitpoints)[0];
}
