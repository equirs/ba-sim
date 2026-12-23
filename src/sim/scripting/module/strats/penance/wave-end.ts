import type { CombatNpcView, Command, HealerView, PlayerApi, Role, RunnerView, ScriptSteps } from "../../core/api";
import { deathTick, poisonEstimate, regenOn } from "./poison";
import { lastChat } from "../calls/chat-calls";
import { lateRunnerLeft } from "../calls/late-runner";
import { mainsLeftoverStall } from "../leftovers/leftover-stall";
import { lobbyWalk } from "../moving/lobby-walk";
import { noteWalk } from "./note-walk";

export { typedTime } from "../../core/time";

const SPAWN_INTERVAL = 10;
// a dying runner dies once it has stood still this long
const RUNNER_DEATH_STILL_TICKS = 3;
// the freeze's last ticks, when a main with nothing queued spams prayers, since each break takes one
const PRAYER_SPAM_TICKS = 2;
// how many prayers a main clicks a tick (logs)
const PRAYERS_PER_TICK = 2;
// A dying fighter or ranger counts dead within this: its death animation starts once it has stood still 3 ticks, and it
// counts 2 ticks in (logs, 2026-11-08)
const DYING_TICKS = 5;
const ESCAPE_CALL = "raa";
// a runner called this long before the hold has spawned again by then
const RESPAWNED_TICKS = 67;

/** Returns the last time in seconds the role typed in friends chat as {@link typedTime} writes it, e.g. "78", or null. */
export function lastTypedTime(p: PlayerApi, role: Role): number | null {
  const typed = lastChat(p, /^\d+(\.\d)?$/, { role, channel: "friends" });
  return typed === undefined ? null : Number(typed.text);
}

/**
 * Returns whether a spawn check still has penance to bring out. A runner left to spawn comes in time unless a teammate
 * called it late (user).
 */
export function penanceLeftToSpawn(m: PlayerApi): boolean {
  const lateRunner = m.game.runnersToSpawn > 0 && lateRunnerLeft(m);
  return m.game.healersToSpawn > 0 || m.game.combatNpcsToSpawn > 0 || lateRunner;
}

/**
 * Returns whether a healer is alive out of the player's view, from the spawn and kill counts.
 *
 * @example
 * ```ts
 * // no forcing for a healer the main can't see, unless a teammate calls the end
 * if (healersOutOfView(d)) {
 *   d.note("a healer is out of view");
 * }
 * ```
 */
export function healersOutOfView(m: PlayerApi): boolean {
  const living = m.game.healers.filter(({ dying }) => !dying).length;
  return m.game.healersOut - m.game.healersKilled > living;
}

/**
 * Waits, from a spawn check's tick, for the check that brings out the healer. One spawns late while too many are alive.
 */
export function* waitForHealerOut(m: PlayerApi, healer: number): ScriptSteps {
  while (m.game.healersOut < healer) {
    yield* m.wait(SPAWN_INTERVAL);
  }
}

// with each healer's last drop in hitpoints, also counts that much a tick, as a main watching the hitsplats guesses
function healersDieWithin(m: PlayerApi, ticks: number, drops: ReadonlyMap<number, number> = new Map()): boolean {
  const last = m.game.tick + ticks;
  return m.game.healers
    .filter((healer) => !healer.dying)
    .every((healer) => countsDeadOn(healer, healer.hitpoints - ticks * (drops.get(healer.id) ?? 0)) <= last);
}

/**
 * Returns the tick the healer counts as dead from its eggs in flight and its next poison hit, or Infinity. Eggs land
 * before the healer's turn, so an egg kill counts a tick later, unless another egg or the healer's own poison hits it
 * for 0 that tick (overkill). A poison kill counts at once.
 */
function countsDeadOn(healer: HealerView, hitpoints: number): number {
  if (hitpoints <= 0) {
    return 0;
  }
  const poisonOn = healer.poisonDamage > 0 ? healer.nextPoisonHit : null;
  const lands = healer.eggHits.map(({ landsOn }) => landsOn);
  const ticks = [...new Set(poisonOn === null ? lands : [...lands, poisonOn])].sort((a, b) => a - b);
  let left = hitpoints;
  for (const tick of ticks) {
    const landing = healer.eggHits.filter(({ landsOn }) => landsOn === tick);
    for (const [i, { damage }] of landing.entries()) {
      left -= damage;
      if (left <= 0) {
        return i < landing.length - 1 || tick === poisonOn ? tick : tick + 1;
      }
    }
    left -= tick === poisonOn ? healer.poisonDamage : 0;
    if (left <= 0) {
      return tick;
    }
  }
  return Infinity;
}

/**
 * Returns whether the runners in view are all dead, or go down within the ticks from food or the eggs flying at them.
 * Runners out of view or still to spawn die in time, as a teammate calls one that would die last (user).
 */
export function dyingRunnersDieWithin(m: PlayerApi, ticks: number): boolean {
  const now = m.game.tick;
  // an egg kill counts once the runner has stood still, as a death on the trap does
  const dies = (runner: RunnerView) =>
    runner.deathCounted ||
    (runner.dying && runner.ticksStandingStill + ticks >= RUNNER_DEATH_STILL_TICKS) ||
    eggDeathTick(runner, now) <= now + ticks;
  return m.game.runners.every(dies);
}

/**
 * Returns the tick the last runner's death counts, from food or the eggs flying at it, or Infinity if one isn't going
 * down.
 */
export function runnersDeathTick(m: PlayerApi): number {
  const now = m.game.tick;
  const deathTick = (runner: RunnerView) => {
    if (runner.deathCounted) {
      return now;
    }
    return runner.dying
      ? now + Math.max(0, RUNNER_DEATH_STILL_TICKS - runner.ticksStandingStill)
      : eggDeathTick(runner, now);
  };
  return m.game.runners.reduce((last, runner) => Math.max(last, deathTick(runner)), now);
}

/**
 * Returns whether the fighters and rangers are all out and the ones in view count as dead within the ticks. One counts
 * once its death animation ends, which breaks the scroller's open interface. Strats kill them before the healers, so
 * ones out of view don't hold a forced end back (user).
 */
export function combatDiesWithin(m: PlayerApi, ticks: number): boolean {
  const counted = ({ dying, deadOn }: CombatNpcView) =>
    deadOn === null ? dying && ticks >= DYING_TICKS : deadOn <= m.game.tick + ticks;
  return m.game.combatNpcsToSpawn === 0 && m.game.combatNpcs.every(counted);
}

/**
 * Returns the tick the eggs flying at the runner get its death counted, or Infinity if they don't kill it. It starts
 * dying on the tick the killing egg lands and counts once it has stood still long enough, that tick included. A runner
 * that's walking is taken to walk until the egg lands.
 */
function eggDeathTick({ eggHits, hitpoints, ticksStandingStill }: RunnerView, now: number): number {
  let damage = 0;
  for (const { landsOn, damage: hit } of [...eggHits].sort((a, b) => a.landsOn - b.landsOn)) {
    damage += hit;
    if (damage >= hitpoints) {
      const stillThen = ticksStandingStill > 0 ? ticksStandingStill + landsOn - now : 1;
      return landsOn + Math.max(0, RUNNER_DEATH_STILL_TICKS - stillThen);
    }
  }
  return Infinity;
}

/**
 * Holds the wave end check with forcing items until the last penance dies, so the check runs on that tick. Each tick
 * reads the note and the tablet and feels the locator orb, which closes the note's second as the queue opens it. That
 * leaves one interface up, which a shot or splat earlier in the tick can't stop, and which the last death breaks. It also
 * leaves little to dismiss once the wave ends. Without an orb it reads the tablet twice, which can leave two up, so
 * it keeps one when the last death looks two ticks off. A check can't wait while penance are left to spawn, since it
 * spawns them too, and a call change breaks the interfaces. Any left up once every penance is dead are closed with
 * the orb when two are up, and the last with a lobby walk. With none up, it walks into the lobby ahead of the check. Reads do nothing while the scroller is frozen, which lasts through the check
 * their stall held, so only interfaces queued before it carry the force through. Without those, it spams a prayer over
 * the freeze's last ticks when the wave won't end on that check. With a healer alive out of view and no teammate calling
 * the last death's tick as `calledEnd`, it holds for the penance in view only, which the last of them breaks, and lets
 * the checks run once none are left in view (user). Runners out of view don't hold it, as a teammate calls one that
 * dies last (user). It stops holding once the defender calls "raa" for a runner that escapes, which only spawns again on
 * a check (user).
 */
export function* holdWaveEndCheck(
  m: PlayerApi,
  runnersDieWithin: (m: PlayerApi, ticks: number) => boolean = dyingRunnersDieWithin,
  calledEnd: () => number | null = () => null,
): ScriptSteps {
  let seen = new Map<number, number>();
  const combatLeft = () => m.game.combatNpcsToSpawn > 0 || m.game.combatNpcs.length > 0;
  const start = m.game.tick;
  const escaped = () => escapeCalledSince(m, start - RESPAWNED_TICKS);
  const runnersLeft = () => m.game.runners.some(unkilled) || (escaped() && m.game.runnersLeft > 0) || lateRunnerLeft(m);
  while (m.game.healersKilled < m.game.healersTotal || runnersLeft() || combatLeft()) {
    const drops = new Map(m.game.healers.map(({ id, hitpoints }) => [id, (seen.get(id) ?? hitpoints) - hitpoints]));
    seen = new Map(m.game.healers.map(({ id, hitpoints }) => [id, hitpoints]));
    const blind = healersOutOfView(m) && calledEnd() === null;
    const dieWithin = (ticks: number, trends?: ReadonlyMap<number, number>) =>
      unseenDieWithin(m, ticks, calledEnd(), blind) &&
      combatDiesWithin(m, ticks) &&
      runnersDieWithin(m, ticks) &&
      healersDieWithin(m, ticks, trends);
    const known = (ticks: number) => deathsKnown(m, calledEnd(), ticks);
    yield* holdTick(m, {
      dieWithin,
      known,
      drops,
      runnersDieWithin,
      blind: escaped() || lateRunnerUnseen(m) || (blind && !penanceInView(m)),
    });
  }
  yield* releaseIntoLobby(m);
}

// Lets the check end the wave with every penance dead, with the main walking into the lobby: the last interface closes
// with the walk, or with none up, the walk goes out ahead of the check
function* releaseIntoLobby(m: PlayerApi): ScriptSteps {
  if (m.me.interfacesUp === 0 && m.game.nextSpawnCheck > m.game.tick) {
    const check = m.game.nextSpawnCheck;
    yield* m.waitUntil(() => check - m.game.tick <= LOBBY_WALK_LEAD, Infinity);
    yield* m.send(lobbyWalk(m, check - m.game.tick + 1));
  }
  while (m.me.interfacesUp > 0) {
    // the orb closes the open interface and then the one the queue opens behind it, in one tick
    const orb = m.clicks.feel("locator-orb");
    yield* m.send(...(m.me.interfacesUp > 1 && orb.length > 0 ? orb : [releasingClick(m)]));
  }
}

interface HoldState {
  readonly dieWithin: (ticks: number, trends?: ReadonlyMap<number, number>) => boolean;
  /** Returns whether the deaths within the ticks are certain, rather than guessed. */
  readonly known: (ticks: number) => boolean;
  readonly drops: ReadonlyMap<number, number>;
  readonly runnersDieWithin: (m: PlayerApi, ticks: number) => boolean;
  /**
   * Whether a runner escaped, or a healer is alive out of view with no called end and none of the penance left are in
   * view.
   */
  readonly blind: boolean;
}

function escapeCalledSince(m: PlayerApi, tick: number): boolean {
  const called = lastChat(m, ESCAPE_CALL, { role: "defender" });
  return called !== undefined && called.tick >= tick;
}

// One tick of the hold. A main can't time a blind force, which risks as much anti as it saves (user).
function* holdTick(m: PlayerApi, { dieWithin, known, drops, runnersDieWithin, blind }: HoldState): ScriptSteps {
  const stall = clickLandsFrozen(m) ? null : mainsLeftoverStall(m);
  if (stall !== null) {
    m.note(`stalled with the ${stall} for the leftovers`);
    yield* m.stall(stall);
  } else if (blind) {
    yield* m.me.interfacesUp > 0 ? m.send(m.clicks.closeInterface()) : m.wait();
  } else if (shrinkDue(m, dieWithin, runnersDieWithin)) {
    m.note("shrank over the call change");
    yield* m.stall("shrink", ...m.clicks.read("scrawled-note"), ...m.clicks.read("stone-tablet"));
  } else {
    const clicks = forceClicks(m, { dieWithin, known, drops });
    yield* clicks.length > 0 ? m.send(...clicks) : m.wait();
  }
}

// whether the runner called late is out and alive somewhere the main can't see, so it can't time the end
function lateRunnerUnseen(m: PlayerApi): boolean {
  return m.game.runnersToSpawn === 0 && lateRunnerLeft(m) && !m.game.runners.some(unkilled);
}

// Whether the healers alive out of view, from the spawn and kill counts, die within the ticks: only by a teammate's
// called end tick, since the player can't see them. A blind hold leaves the healers out. Runners out of view die in
// time, as a teammate calls one that would die last (user).
function unseenDieWithin(m: PlayerApi, ticks: number, calledEnd: number | null, blind: boolean): boolean {
  const healers = !blind && healersOutOfView(m);
  const last = m.game.tick + ticks;
  return !(healers && !unseenHealersDie(m, last)) || (calledEnd !== null && last >= calledEnd);
}

// whether any living healer, runner, fighter or ranger is in view
function penanceInView({ game }: PlayerApi): boolean {
  const alive = ({ dying }: { dying: boolean }) => !dying;
  return game.healers.some(alive) || game.runners.some(unkilled) || game.combatNpcs.some(alive);
}

// a dying runner counts until it dies, since one that ate out of view still holds the check
function unkilled({ dying, deathCounted, ticksStandingStill }: RunnerView): boolean {
  return !deathCounted && !(dying && ticksStandingStill >= RUNNER_DEATH_STILL_TICKS);
}

/**
 * Returns whether every healer out of view dies by the tick to its poison as last seen, which food and eggs since only
 * bring sooner. A healer the player never saw might live.
 */
export function unseenHealersDie(m: PlayerApi, last: number): boolean {
  const visible = new Set(m.game.healers.map(({ id }) => id));
  for (let id = 1; id <= m.game.healersOut; id++) {
    const seen = visible.has(id) ? undefined : m.game.lastSeenHealer(id);
    if (!visible.has(id) && seen === undefined) {
      return false;
    }
    if (seen !== undefined && !seen.healer.dying) {
      const dies = deathTick(poisonEstimate(seen.healer), seen.seenOn, (tick) => regenOn(seen.healer, tick));
      if (dies > last) {
        return false;
      }
    }
  }
  return true;
}

// the tick's clicks that hold the check until the last death, or none to wait
// how many ticks ahead of the call change the main shrinks, so the shrink's freeze covers it
const SHRINK_LEAD = 2;

// Whether the main shrinks to keep the force over the coming call change, which clears the interfaces holding the
// check unless a stall's freeze covers it (user). The note and tablet read with it carry the force through. A runner
// still alive lets the change through, since a force held past it keeps the spawn checks from respawning the logs a
// broken trap needs.
function shrinkDue(
  m: PlayerApi,
  dieWithin: (ticks: number) => boolean,
  runnersDieWithin: (m: PlayerApi, ticks: number) => boolean,
): boolean {
  const toCall = m.game.nextCallChange - m.game.tick;
  const stalled = (m.game.stallEndsOn ?? 0) > m.game.tick;
  const healersLeft = !dieWithin(toCall) && runnersDieWithin(m, toCall);
  return !stalled && toCall <= SHRINK_LEAD && healersLeft && m.me.canStall("shrink");
}

function forceClicks(
  m: PlayerApi,
  { dieWithin, known, drops }: Pick<HoldState, "dieWithin" | "known" | "drops">,
): Command[] {
  const up = m.me.interfacesUp;
  if (clickLandsFrozen(m) || penanceLeftToSpawn(m)) {
    return heldClicks(m, dieWithin);
  }
  if (up === 0 && checkEndsWave(m, (ticks) => dieWithin(ticks) && known(ticks))) {
    return walkAheadOfCheck(m);
  }
  if (dieWithin(1)) {
    return deathTickClicks(m, up, dieWithin(0) || known(1));
  }
  if (m.clicks.feel("locator-orb").length === 0 && dieWithin(2, drops)) {
    return up === 1 ? [] : loneHold(m, up);
  }
  return up > 0 || m.game.nextSpawnCheck <= m.game.tick + 1 ? stackedHold(m) : [];
}

// the scroller stays frozen through the tick the checks their stall held run
function clickLandsFrozen({ game }: PlayerApi): boolean {
  return game.stallEndsOn !== null && game.tick + 1 <= game.stallEndsOn;
}

// The death breaks the open one and one behind it, unless an orb's close is the tick's break or the deaths came before
// the queue opened it (e.g. on a stall's last tick). Escape can't reach seconds still queued behind a stall, which the
// orb clears (recording: Feel on the cape stall's last tick ended on 75.0). With the death tick certain, a walk closes
// the last one just ahead of the death instead, so the wave ends that tick with the main walking (user). On a guess, the
// note takes its place with a walk, which holds on if the death comes later.
function deathTickClicks(m: PlayerApi, up: number, certain: boolean): Command[] {
  const orb = m.clicks.feel("locator-orb");
  if (up > 1) {
    return orb.length > 0 ? orb : [m.clicks.closeInterface()];
  }
  if (up === 0) {
    return [];
  }
  return certain ? [releasingClick(m)] : noteWalk(m);
}

// the ticks ahead of a check that ends the wave on its own a lobby walk goes out
const LOBBY_WALK_LEAD = 3;

// Whether the coming check ends the wave with nothing held, from deaths certain by then. The main walks into the lobby
// ahead of it.
function checkEndsWave(m: PlayerApi, surelyDieWithin: (ticks: number) => boolean): boolean {
  const ahead = m.game.nextSpawnCheck - m.game.tick;
  return ahead >= 1 && ahead <= LOBBY_WALK_LEAD && surelyDieWithin(ahead);
}

// a lobby walk that's still going at the coming check, unless the main is walking already
function walkAheadOfCheck(m: PlayerApi): Command[] {
  return m.me.destination === null ? [lobbyWalk(m, m.game.nextSpawnCheck - m.game.tick + 1)] : [];
}

// Whether the deaths within the ticks are certain rather than guessed: the ones in view are, and healers out of view
// only by a teammate's called end (user). A walk that closes the interface a tick before an uncertain death lets the check
// pass, and the wave waits for the next one. Runners out of view are trusted as in the rest of the hold.
function deathsKnown(m: PlayerApi, calledEnd: number | null, ticks: number): boolean {
  const spawnsLeft = m.game.runnersToSpawn + m.game.healersToSpawn + m.game.combatNpcsToSpawn;
  const unseenKnown = !healersOutOfView(m) || (calledEnd !== null && calledEnd <= m.game.tick + ticks);
  return spawnsLeft === 0 && unseenKnown && healersSurelyDieWithin(m, ticks);
}

// the health bar's steps, which logs put at 1 + 29 * hitpoints / max
const BAR_STEPS = 29;

// Whether the healers in view die within the ticks even at the top of their health bar's step, since the player reads
// the lowest hitpoints that fit it
function healersSurelyDieWithin(m: PlayerApi, ticks: number): boolean {
  const last = m.game.tick + ticks;
  const top = ({ hitpoints, maxHitpoints }: HealerView) => hitpoints + Math.ceil(maxHitpoints / BAR_STEPS) - 1;
  return m.game.healers.filter(({ dying }) => !dying).every((healer) => countsDeadOn(healer, top(healer)) <= last);
}

// Closes an interface: the last one with a walk into the next wave's lobby, since a walk that lets the check end the wave
// carries over (user). A walk with another queued only closes the open one, so that takes Escape.
function releasingClick(m: PlayerApi): Command {
  return m.me.interfacesUp === 1 ? lobbyWalk(m) : m.clicks.closeInterface();
}

// The clicks while a stall runs or penance are left to spawn, which the check has to bring out. During a stall, prayers
// near its end when nothing is queued hold the check it delays past a death after it. A break takes only one of them.
function heldClicks(m: PlayerApi, dieWithin: (ticks: number) => boolean): Command[] {
  const toSpawn = penanceLeftToSpawn(m);
  if (!clickLandsFrozen(m)) {
    return m.me.interfacesUp > 0 ? [m.clicks.closeInterface()] : [];
  }
  const checkIn = (m.game.stallEndsOn ?? m.game.tick) - m.game.tick;
  const queues = m.me.interfacesUp === 0 && checkIn <= PRAYER_SPAM_TICKS && !toSpawn;
  return queues && !dieWithin(checkIn) ? Array.from({ length: PRAYERS_PER_TICK }, () => m.clicks.prayer("Smite")) : [];
}

// a tick's clicks that leave the tablet's second up, or with no orb one open and another queued, or a lone prayer box
// without forcing items
function stackedHold(m: PlayerApi): Command[] {
  const note = m.clicks.read("scrawled-note");
  const tablet = m.clicks.read("stone-tablet");
  const orb = m.clicks.feel("locator-orb");
  if (note.length > 0 && tablet.length > 0) {
    return [...note, ...tablet, ...(orb.length > 0 ? orb : tablet)];
  }
  const notes = [...note, ...m.clicks.read("translated-note")];
  return notes.length > 0 ? notes : loneHold(m, 0);
}

// a tick's clicks that leave one interface up for a death to break: Escape on a stack of two leaves the queued one, and
// two tablet reads leave the tablet's second, or else a prayer leaves its box
function loneHold(m: PlayerApi, up: number): Command[] {
  const tablet = m.clicks.read("stone-tablet");
  if (up >= 2) {
    return [m.clicks.closeInterface()];
  }
  return tablet.length > 0 ? [...tablet, ...tablet] : [m.clicks.prayer("Smite")];
}

/**
 * Starts the worn cape's emote with the clicks given, calling its end in friends chat, for a main's stall that holds the
 * wave end check (user).
 *
 * @example
 * ```ts
 * yield* capeToEnd(d, ...guaranteedInterface(d));
 * ```
 */
export function* capeToEnd(m: PlayerApi, ...first: Command[]): ScriptSteps {
  const cape = m.me.capeStall;
  if (cape === null) {
    throw new Error("No cape with an emote is worn");
  }
  m.callStallEnd(cape);
  yield* m.stall(cape, ...first);
}
