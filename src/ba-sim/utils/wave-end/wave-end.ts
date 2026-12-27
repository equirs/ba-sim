import type { CombatNpcView, Command, HealerView, PlayerApi, Role, RunnerView, ScriptSteps } from "../../core/api";
import { deathTick, poisonEstimate, regenOn } from "../penance/poison";
import { lastChat } from "../calls/chat-calls";
import { escapeCalledSince, lateRunnerLeft, RESPAWNED_TICKS } from "../calls/late-runner";
import { mainsLeftoverStall } from "./leftover-stall";
import { lobbyWalk } from "./lobby-walk";
import { noteWalk } from "./note-walk";
import { SPAWN_INTERVAL } from "../../mechanics";

export { typedTime } from "../../core/time";

// a dying runner's death counts once it has stood still for this many ticks
const RUNNER_DEATH_STILL_TICKS = 3;
// how many of a freeze's last ticks a main with nothing queued spams prayers on, since each break only closes one
const PRAYER_SPAM_TICKS = 2;
// how many prayers a main clicks in a tick
const PRAYERS_PER_TICK = 2;
// A dying fighter or ranger counts as dead within this many ticks. It stands still for 3 ticks, then its death
// animation starts, and the death counts 2 ticks into that.
const DYING_TICKS = 5;

/**
 * Returns the last time in seconds that the role typed in friends chat, formatted like `typedTime`, e.g. "78", or null.
 *
 * @category Chat calls
 */
export function lastTypedTime(p: PlayerApi, role: Role): number | null {
  const typed = lastChat(p, /^\d+(\.\d)?$/, { role, channel: "friends" });
  return typed === undefined ? null : Number(typed.text);
}

/**
 * Returns whether the spawn checks still have penance to bring out. The last runner is assumed to spawn in time unless
 * a teammate called it late.
 *
 * @category Spawns and deaths
 */
export function penanceLeftToSpawn(m: PlayerApi): boolean {
  const lateRunner = m.game.runnersToSpawn > 0 && lateRunnerLeft(m);
  return m.game.healersToSpawn > 0 || m.game.combatNpcsToSpawn > 0 || lateRunner;
}

/**
 * Returns whether a healer is alive out of the player's view, based on the spawn and kill counts.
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
 * Waits for the healer to spawn, starting on a spawn check's tick and going one check at a time. It spawns late while
 * too many are alive.
 *
 * @category Spawns and deaths
 */
export function* waitForHealerOut(m: PlayerApi, healer: number): ScriptSteps {
  while (m.game.healersOut < healer) {
    yield* m.wait(SPAWN_INTERVAL);
  }
}

// `drops` has each healer's last loss of hitpoints; if given, assumes it loses that much every tick, as a main would
// guess from the hitsplats
function healersDieWithin(m: PlayerApi, ticks: number, drops: ReadonlyMap<number, number> = new Map()): boolean {
  const last = m.game.tick + ticks;
  return m.game.healers
    .filter((healer) => !healer.dying)
    .every((healer) => countsDeadOn(healer, healer.hitpoints - ticks * (drops.get(healer.id) ?? 0)) <= last);
}

/**
 * Returns the tick the healer counts as dead from its eggs in flight and next poison hit, or Infinity if it survives.
 * Eggs land before the healer's turn, so an egg kill counts a tick later, unless another egg or its poison hits it for
 * 0 on that tick (overkill). A poison kill counts right away.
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
 * Returns whether the runners in view are all dead, or will die within the ticks from food or the eggs in flight to
 * them. Assumes that runners out of view or yet to spawn die in time, since a teammate calls one that would die last.
 *
 * @category Spawns and deaths
 */
export function dyingRunnersDieWithin(m: PlayerApi, ticks: number): boolean {
  const now = m.game.tick;
  // an egg kill counts once the runner has stood still, like a death on the trap
  const dies = (runner: RunnerView) =>
    runner.deathCounted ||
    (runner.dying && runner.ticksStandingStill + ticks >= RUNNER_DEATH_STILL_TICKS) ||
    eggDeathTick(runner, now) <= now + ticks;
  return m.game.runners.every(dies);
}

/**
 * Returns the tick that the last runner's death counts, from food or the eggs in flight to it, or Infinity if one will
 * survive.
 *
 * @category Spawns and deaths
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
 * Returns whether the fighters and rangers have all spawned, and the ones in view will count as dead within the ticks.
 * One counts once its death animation ends, which breaks the scroller's open interface. Ones out of view don't matter,
 * since strats kill them before the healers.
 */
export function combatDiesWithin(m: PlayerApi, ticks: number): boolean {
  const counted = ({ dying, deadOn }: CombatNpcView) =>
    deadOn === null ? dying && ticks >= DYING_TICKS : deadOn <= m.game.tick + ticks;
  return m.game.combatNpcsToSpawn === 0 && m.game.combatNpcs.every(counted);
}

/**
 * Returns the tick that the runner's death counts from the eggs in flight to it, or Infinity if they don't kill it. It
 * starts dying on the tick the killing egg lands, and counts once it has stood still long enough, including that tick.
 * If the runner is walking, assumes it keeps walking until the egg lands.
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
 * Holds the wave end check with forcing items until the last penance dies, so the check runs on that tick.
 *
 * Each tick, reads the note and the tablet and feels the locator orb, which closes the note's second interface as it
 * opens. That leaves one interface up for the last death to break, even if a shot or hitsplat came earlier in the tick.
 * It also leaves little to close after the wave. Without an orb, reads the tablet twice, which can leave two up, and
 * drops to one when the last death looks 2 ticks away.
 *
 * Doesn't hold while penance are left to spawn, since the check brings them out. A call change breaks the interfaces.
 * Reads do nothing while a stall freezes the scroller, so only interfaces queued before it carry the force through.
 * Without any, spams a prayer over the freeze's last ticks if the wave won't end on that check.
 *
 * If a healer is alive out of view and no teammate called when the last death is (`calledEnd`), only holds for the
 * penance in view, then lets the checks run. Runners out of view don't count, since a teammate calls one that dies
 * last. Stops holding once the defender calls "raa" for an escaping runner, which needs a check to respawn.
 *
 * Once every penance is dead, closes the interfaces with the orb if two are up, and the last one with a lobby walk. If
 * none are up, walks before the check.
 *
 * @category Forcing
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
  let redsBefore = 0;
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
    const redReady = redsBefore > 0;
    redsBefore = m.game.eggsLoaded("red");
    yield* holdTick(m, {
      redReady,
      dieWithin,
      known,
      drops,
      runnersDieWithin,
      blind: escaped() || lateRunnerUnseen(m) || (blind && !penanceInView(m)),
    });
  }
  yield* releaseIntoLobby(m);
}

// Lets the check end the wave with every penance dead and the main walking into the lobby. The walk closes the last
// interface, or starts before the check if none are open.
function* releaseIntoLobby(m: PlayerApi): ScriptSteps {
  if (m.me.interfacesUp === 0 && m.game.nextSpawnCheck > m.game.tick) {
    const check = m.game.nextSpawnCheck;
    yield* m.waitUntil(() => check - m.game.tick <= LOBBY_WALK_LEAD, Infinity);
    yield* m.send(lobbyWalk(m, check - m.game.tick + 1));
  }
  while (m.me.interfacesUp > 0) {
    // the orb closes the open interface and the queued one that opens after it, in one tick
    const orb = m.clicks.feel("locator-orb");
    yield* m.send(...(m.me.interfacesUp > 1 && orb.length > 0 ? orb : [releasingClick(m)]));
  }
}

interface HoldState {
  /**
   * Whether a red was already loaded a tick ago. One loaded on this tick can't be fired in a stall that starts on the
   * next.
   */
  readonly redReady: boolean;
  readonly dieWithin: (ticks: number, trends?: ReadonlyMap<number, number>) => boolean;
  /** Returns whether the deaths within the ticks are certain, rather than guessed. */
  readonly known: (ticks: number) => boolean;
  readonly drops: ReadonlyMap<number, number>;
  readonly runnersDieWithin: (m: PlayerApi, ticks: number) => boolean;
  /**
   * Whether to stop holding: a runner escaped, or a healer is alive out of view with no called end and no penance in
   * view.
   */
  readonly blind: boolean;
}

// One tick of the hold. A main can't time a blind force, which is as likely to add anti as to save time.
function* holdTick(
  m: PlayerApi,
  { redReady, dieWithin, known, drops, runnersDieWithin, blind }: HoldState,
): ScriptSteps {
  const stall = clickLandsFrozen(m) || !redReady ? null : mainsLeftoverStall(m);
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

// whether the runner that was called late is out and alive but not in view, so the main can't time the end
function lateRunnerUnseen(m: PlayerApi): boolean {
  return m.game.runnersToSpawn === 0 && lateRunnerLeft(m) && !m.game.runners.some(unkilled);
}

// Whether the healers alive out of view, based on the spawn and kill counts, die within the ticks. The player can't see
// them, so this needs a teammate's called end. A blind hold ignores these healers. Runners out of view are assumed to
// die in time, since a teammate calls one that would die last.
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

// a dying runner counts until its death does, since one that ate out of view still holds up the check
function unkilled({ dying, deathCounted, ticksStandingStill }: RunnerView): boolean {
  return !deathCounted && !(dying && ticksStandingStill >= RUNNER_DEATH_STILL_TICKS);
}

/**
 * Returns whether every healer out of view dies by the tick, based on its poison when last seen. Any food or eggs since
 * then only make that sooner. A healer that the player never saw might survive.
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

// how many ticks before the call change the main shrinks, so that the shrink's freeze covers it
const SHRINK_LEAD = 2;

// Whether to shrink to keep the force over the next call change. The change closes the interfaces holding the check
// unless a stall's freeze covers it. The note and tablet read along with it carry the force through. Doesn't shrink
// while a runner is alive, since holding the check longer keeps logs from respawning, which a broken trap needs.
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

// the tick's clicks that hold the check until the last death, or none to wait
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

// the scroller stays frozen through the tick that the delayed checks run on
function clickLandsFrozen({ game }: PlayerApi): boolean {
  return game.stallEndsOn !== null && game.tick + 1 <= game.stallEndsOn;
}

// The last death breaks the open interface and one queued behind it. It only breaks one if an orb already used the
// tick's break, or if the deaths came before the queued one opened, e.g. on a stall's last tick. Escape can't reach
// interfaces still queued behind a stall, but the orb clears them. If the death's tick is certain, a walk closes the
// last interface just before it, so the wave ends that tick with the main walking. If it's a guess, a note and a walk
// replace it, which keeps holding if the death comes later.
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

// how many ticks before a check that ends the wave to click the lobby walk
const LOBBY_WALK_LEAD = 3;

// Whether the next check ends the wave without holding it, based on deaths that are certain by then. The main walks
// into the lobby before it.
function checkEndsWave(m: PlayerApi, surelyDieWithin: (ticks: number) => boolean): boolean {
  const ahead = m.game.nextSpawnCheck - m.game.tick;
  return ahead >= 1 && ahead <= LOBBY_WALK_LEAD && surelyDieWithin(ahead);
}

// a lobby walk that's still going on the next check, unless the main is already walking
function walkAheadOfCheck(m: PlayerApi): Command[] {
  return m.me.destination === null ? [lobbyWalk(m, m.game.nextSpawnCheck - m.game.tick + 1)] : [];
}

// Whether the deaths within the ticks are certain rather than guessed. Deaths in view are, but healers out of view need
// a teammate's called end. If a walk closes the interface a tick before an uncertain death, the check passes and the
// wave waits for the next one. Like the rest of the hold, this assumes that runners out of view die in time.
function deathsKnown(m: PlayerApi, calledEnd: number | null, ticks: number): boolean {
  const spawnsLeft = m.game.runnersToSpawn + m.game.healersToSpawn + m.game.combatNpcsToSpawn;
  const unseenKnown = !healersOutOfView(m) || (calledEnd !== null && calledEnd <= m.game.tick + ticks);
  return spawnsLeft === 0 && unseenKnown && healersSurelyDieWithin(m, ticks);
}

// how many steps the health bar has: 1 + 29 * hitpoints / max
const BAR_STEPS = 29;

// Whether the healers in view die within the ticks even with the most hitpoints that fit their health bars, since the
// player reads the fewest.
function healersSurelyDieWithin(m: PlayerApi, ticks: number): boolean {
  const last = m.game.tick + ticks;
  const top = ({ hitpoints, maxHitpoints }: HealerView) => hitpoints + Math.ceil(maxHitpoints / BAR_STEPS) - 1;
  return m.game.healers.filter(({ dying }) => !dying).every((healer) => countsDeadOn(healer, top(healer)) <= last);
}

// Closes an interface. The last one is closed by walking, since a walk that lets the check end the wave carries on in
// the next wave's lobby. With another one queued, a walk would only close the open one, so this uses Escape.
function releasingClick(m: PlayerApi): Command {
  return m.me.interfacesUp === 1 ? lobbyWalk(m) : m.clicks.closeInterface();
}

// The clicks while a stall runs, or while penance are left to spawn, which needs the check to run. With nothing queued
// near a stall's end, prayers hold the delayed check past a death that comes after it. A break only closes one of them.
function heldClicks(m: PlayerApi, dieWithin: (ticks: number) => boolean): Command[] {
  const toSpawn = penanceLeftToSpawn(m);
  if (!clickLandsFrozen(m)) {
    return m.me.interfacesUp > 0 ? [m.clicks.closeInterface()] : [];
  }
  const checkIn = (m.game.stallEndsOn ?? m.game.tick) - m.game.tick;
  const queues = m.me.interfacesUp === 0 && checkIn <= PRAYER_SPAM_TICKS && !toSpawn;
  return queues && !dieWithin(checkIn) ? Array.from({ length: PRAYERS_PER_TICK }, () => m.clicks.prayer("Smite")) : [];
}

// a tick's clicks that leave the tablet's second interface up, or without an orb, one open and one queued, or without
// forcing items, a lone prayer box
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

// a tick's clicks that leave one interface open for a death to break; Escape closes one of a stack of two, two tablet
// reads leave the tablet's second, and a prayer leaves its box
function loneHold(m: PlayerApi, up: number): Command[] {
  const tablet = m.clicks.read("stone-tablet");
  if (up >= 2) {
    return [m.clicks.closeInterface()];
  }
  return tablet.length > 0 ? [...tablet, ...tablet] : [m.clicks.prayer("Smite")];
}

/**
 * Starts the worn cape's emote along with the given clicks, and calls when it ends in friends chat. For a main's stall
 * that holds the wave end check.
 *
 * @example
 * ```ts
 * yield* capeToEnd(d, ...guaranteedInterface(d));
 * ```
 *
 * @category Forcing
 */
export function* capeToEnd(m: PlayerApi, ...first: Command[]): ScriptSteps {
  const cape = m.me.capeStall;
  if (cape === null) {
    throw new Error("No cape with an emote is worn");
  }
  m.callStallEnd(cape);
  yield* m.stall(cape, ...first);
}
