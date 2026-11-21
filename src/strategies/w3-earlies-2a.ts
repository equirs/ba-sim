import { teammateScript, tile, type AttackStyle, type CombatNpcView, type PlayerApi, type ScriptSteps } from "ba-sim";
import {
  fightOne,
  guessOrder,
  hearStyle,
  readCallFromGuesses,
  styleReader,
  swingsOffCallChange,
  switchTo,
  takeArrows,
  waitForEggToTell,
} from "ba-sim/strats";
import { RANGER_SPAWN, RUN_UP_WEST_START } from "ba-sim/tiles";

// east of the ranger spawn, where the 2a shoots rangers as they spawn
const BESIDE_RANGER_SPAWN = tile(RANGER_SPAWN.x + 1, RANGER_SPAWN.y);
const TICK = 0.6;
// the call change, when the main guesses first and the 2a a tick later
const MAIN_GUESS = 30.0;
const SECOND_GUESS = 30.6;
// the last shot before the guess that leaves the bow ready for it
const LAST_SHOT_BEFORE_GUESS = 29.4;
const SPECCED_SPAWNS = [30.0, 36.0];

const isClawSpecced = (npc: CombatNpcView) =>
  npc.kind === "ranger" && SPECCED_SPAWNS.some((seconds) => npc.spawnedOn === Math.round(seconds / TICK));
const distance = (a: { x: number; y: number }, b: { x: number; y: number }) =>
  Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y));

// the main claw specs the 6s fighter and kills it quickly, so the 2a leaves it alone (user)
const isSixesFighter = (npc: CombatNpcView) => npc.kind === "fighter" && npc.id === 1;

// rangers first, nearest first, then fighters
function nextTarget(a: PlayerApi): CombatNpcView | undefined {
  const score = (npc: CombatNpcView) => (npc.kind === "ranger" ? 0 : 1000) + distance(npc.position, a.me.position);
  return a.game.combatNpcs.filter((npc) => !npc.dying && !isSixesFighter(npc)).sort((p, q) => score(p) - score(q))[0];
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
  const offMain = main === undefined || distance(main.position, npc.position) > 1;
  return movedEast && offMain && distance(a.me.position, npc.position) <= BOW_RANGE;
}

// a fighter that wandered off both attackers, or is drifting east, not re-tagged lately; a hit lures it back (user)
function wanderingFighter(a: PlayerApi, retags: Retags): CombatNpcView | undefined {
  const attackers = a.game.players("attacker").map(({ position }) => position);
  return a.game.combatNpcs.find(
    (npc) =>
      npc.kind === "fighter" &&
      !npc.dying &&
      !isSixesFighter(npc) &&
      (attackers.every((at) => distance(at, npc.position) > WANDER_RANGE) || driftingEast(a, npc, retags)) &&
      a.tick - (retags.on.get(npc.id) ?? -Infinity) >= RETAG_TICKS,
  );
}

/**
 * The npcs the 2a's own shots will kill before they land, from XP drops, which a hit's hitpoints cap (user). A venator
 * drop merges its bounces, so it marks none.
 */
class KillShots {
  private seen = 0;
  private aimedAt: CombatNpcView | null = null;
  private readonly doomed: CombatNpcView[] = [];

  aim(npc: CombatNpcView | null): void {
    this.aimedAt = npc;
  }

  update(a: PlayerApi): void {
    const drops = a.me.xpDrops;
    const target = this.aimedAt === null ? undefined : a.game.combatNpcs.find((npc) => sameNpc(npc, this.aimedAt!));
    for (const { damage } of drops.slice(this.seen)) {
      if (target !== undefined && damage >= target.hitpoints) {
        this.doomed.push(target);
      }
    }
    this.seen = drops.length;
  }

  has(npc: CombatNpcView): boolean {
    return this.doomed.some((doomed) => sameNpc(doomed, npc));
  }
}

// the highest hitpoints npc in the venator's reach with another next to it, whose arrows bounce for more damage than
// the 3rd age bow; with no bounce, the venator's 4 ticks on rapid lose to the bow (user). Dying and doomed npcs don't
// count, since the bounce would be wasted on them (user).
function venatorTarget(a: PlayerApi, kills: KillShots): CombatNpcView | undefined {
  const living = a.game.combatNpcs.filter((npc) => !npc.dying && !kills.has(npc));
  return living
    .filter((npc) => !isSixesFighter(npc) && distance(npc.position, a.me.position) <= VENATOR_RANGE)
    .filter((npc) =>
      living.some((other) => !sameNpc(other, npc) && distance(other.position, npc.position) <= BOUNCE_RANGE),
    )
    .sort((p, q) => q.hitpoints - p.hitpoints)[0];
}

// penance spawn checks come every 10 ticks, and wave 3 has 6 rangers
const SPAWN_EVERY = 10;
const RANGERS = 6;

// a ranger spawns next tick beside a living npc, so the venator wielded now hits the fresh spawn on its spawn tick and
// bounces onto the other (user)
function bouncesOffNextSpawn(a: PlayerApi, kills: KillShots): boolean {
  const spawnTick = a.tick + 1;
  const spawned = Math.max(0, ...a.game.combatNpcs.filter(({ kind }) => kind === "ranger").map(({ id }) => id));
  const specced = SPECCED_SPAWNS.some((seconds) => Math.round(seconds / TICK) === spawnTick);
  return (
    spawnTick % SPAWN_EVERY === 0 &&
    spawned < RANGERS &&
    !specced &&
    // the click on the fresh spawn goes off a tick after it spawns
    a.me.attackReadyOn <= spawnTick + 1 &&
    distance(a.me.position, RANGER_SPAWN) <= VENATOR_RANGE &&
    a.game.combatNpcs.some(
      (npc) => !npc.dying && !kills.has(npc) && distance(npc.position, RANGER_SPAWN) <= BOUNCE_RANGE,
    )
  );
}

// the shot when the bow is ready: re-tagging a wandering fighter, the venator into a group, or the bow at the target
function* shoot(
  a: PlayerApi,
  target: CombatNpcView,
  call: AttackStyle,
  { retags, kills }: { readonly retags: Retags; readonly kills: KillShots },
): ScriptSteps {
  const wanderer = wanderingFighter(a, retags);
  if (wanderer !== undefined) {
    // walks into range if it must, and counts the re-tag once the shot leaves
    const readyBefore = a.me.attackReadyOn;
    kills.aim(wanderer);
    yield* a.send(...switchTo(a, "bow", call), a.clicks.attack(wanderer, { standIn: false }));
    const gone = () => !a.game.combatNpcs.some((npc) => sameNpc(npc, wanderer) && !npc.dying);
    yield* a.waitUntil(() => a.me.attackReadyOn !== readyBefore || gone(), RETAG_WALK_TICKS);
    retags.on.set(wanderer.id, a.tick);
    return;
  }
  const grouped = venatorTarget(a, kills);
  const [loadout, npc] = grouped === undefined ? (["bow", target] as const) : (["venator", grouped] as const);
  kills.aim(grouped === undefined ? target : null);
  yield* a.send(...switchTo(a, loadout, call), a.clicks.attack(npc, { standIn: false }));
}

/**
 * Shoots rangers, then fighters, walking toward the ranger spawn between shots. Re-tags fighters that wander off and
 * uses the venator bow on groups. Claw specs the 30s and 36s rangers.
 */
function* fightClosingIn(a: PlayerApi, done: () => boolean, given?: () => AttackStyle): ScriptSteps {
  const call = yield* styleReader(a, given);
  const retags: Retags = { on: new Map(), lastX: new Map() };
  const kills = new KillShots();
  const fighterXs = () =>
    new Map(a.game.combatNpcs.filter(({ kind }) => kind === "fighter").map((npc) => [npc.id, npc.position.x]));
  while (!done()) {
    kills.update(a);
    const xs = fighterXs();
    const target = nextTarget(a);
    const there = distance(a.me.position, BESIDE_RANGER_SPAWN) === 0;
    if (target === undefined) {
      yield* there || !a.me.idle ? a.wait() : a.send(a.clicks.walk(BESIDE_RANGER_SPAWN));
    } else if (isClawSpecced(target)) {
      const stop = () => done() || nextTarget(a)?.id !== target.id;
      kills.aim(null);
      yield* fightOne(a, target, { loadout: "claws", spec: true, call, done: stop });
    } else if (bouncesOffNextSpawn(a, kills)) {
      yield* a.send(...switchTo(a, "venator", call()));
    } else if (a.me.attackReadyOn <= a.tick + 1 && swingsOffCallChange(a)) {
      yield* shoot(a, target, call(), { retags, kills });
    } else {
      yield* there ? a.wait() : a.send(a.clicks.walk(BESIDE_RANGER_SPAWN));
    }
    retags.lastX = xs;
  }
}

// beside the ranger spawn by 30.0 with the guess arrows, shoots the 30s ranger at 30.6, then fights in the call the
// splats show. A wrong shot recoils on the 2a at 31.8, before it lands at 32.4 (user).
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
    yield* a.send(a.clicks.attack(target, { standIn: false }));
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
  name: "W3 earlies 2a",
  role: "attacker",
  waves: [3],
  *run(a) {
    a.keepCalling();
    yield* takeArrows(a);
    const red = (yield* waitForEggToTell(a)) === "red-egg";
    const firstCall = yield* hearStyle(a);
    yield* a.startWalking(RUN_UP_WEST_START);
    yield* a.waitUntil(() => a.me.position.x <= 26);
    yield* a.startWalking(BESIDE_RANGER_SPAWN);
    yield* red ? guessCall(a, firstCall) : fightClosingIn(a, () => false);
  },
});
