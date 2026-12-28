import type { HealerApi, HealerView, ScriptSteps, Tile } from "../../core/api";
import { chebyshev, manhattan, sameTile, tile } from "../../core/tile";
import { TICK } from "../../core/time";
import { WEST_LAUNCHER } from "../../tiles";
import { feedFromTile } from "../../utils/healer/tile-feeding";
import { feedUpTo } from "../../utils/healer/healers";
import { deathTick, poisonEstimate } from "../../utils/penance/poison";
import { foodsEaten, hasDied, livingHealer } from "../../utils/penance/last-seen";
import { SPAWN_INTERVAL_SECONDS } from "../../mechanics";
import { luredTo } from "../../utils/penance/healer-targets";

// W10 X: spamming the reserves by the west cannon after the restock.

/** Which reserves to spam by the cannon, by spawn order. */
export interface TenSpam {
  /** Wait beside the cannon for this one. */
  readonly first: number;
  /** Last reserve, can be `spared` foods short if another one outlives it. */
  readonly last: number;
  readonly spared: number;
  /** How many foods each reserve gets. */
  readonly codeFoods: Readonly<Record<number, number>>;
  /** When the last reserve has picked a target. Stay out of healer spawn los until then. */
  readonly lastPicked: number;
  /** What to call if a reserve is missing, e.g. "60sp". */
  readonly lateCall: string;
  /**
   * Whether to finish the first reserve before the others, other than 1 food on each fresh one that walks in.
   * Otherwise, switch to spamming the fresh one.
   */
  readonly finishFirst: boolean;
  /** Whether to step onto the first reserve once it's done, so the next one stops south of it. */
  readonly stepOntoFirst: boolean;
  /**
   * While the first reserve still needs food, don't feed a fresh one until this time and until it's beside you, so you
   * can stay on your tile. E.g. the 42s at 50.4 for X 66s.
   */
  readonly tagFrom: number;
  /** Meet the last reserve here, beside the next one to feed, so you don't have to move for either. */
  readonly meetLastOn: Tile | null;
  /** Whether to save extra foods until every reserve is out, e.g. if only the 36s is at the cannon. */
  readonly spareForLater?: true;
}

/** X 69s: spam the 42s, 48s and 54s. The 54s picks a target a tick after spawning, a late one comes at 60.0. */
export const SIXTY_NINE_SPAM: TenSpam = {
  first: 5,
  last: 7,
  // can leave the 54s 2 short of its 10
  spared: 2,
  codeFoods: { 5: 8, 6: 8, 7: 10 },
  lastPicked: 54.6,
  lateCall: "60sp",
  finishFirst: false,
  stepOntoFirst: true,
  tagFrom: 0,
  meetLastOn: null,
};

// beside the first reserve's spot by main on the ramp, out of healer spawn los
const BY_THE_CANNON = tile(24, 31);

/**
 * Wait by the cannon for the first reserve, spam each one as it comes in. If a fresh one walks within 3 tiles, feed it
 * right away to move in, then give it the rest. Otherwise feed whoever poison kills last.
 * Stay out of healer spawn los until the last reserve picks a target. Call it if a reserve is missing.
 * Returns once every reserve is out and nobody at the cannon needs food.
 */
export function* spamTenReserves(h: HealerApi, spam: TenSpam): ScriptSteps {
  const { first } = spam;
  // if the first reserve is already waiting by the cannon, click it on the way
  const waiting = () => spam.finishFirst && settledAtTheCannon(h, first);
  yield* h.startWalking(BY_THE_CANNON);
  yield* h.waitUntil(() => sameTile(h.me.position, BY_THE_CANNON) || waiting());
  // if it stops away from you (e.g. north of the launcher) or isn't on anyone, go feed it there
  const offTheTile = () => notComing(h, first) || hasDied(h, first) || settledAway(h, first);
  const tagDue = () => freshToTag(h, spam) !== undefined;
  const deadline = () => (offTheTile() || tagDue() ? 0 : Infinity);
  yield* waiting()
    ? feedUpTo(h, first, owed(h, spam, first), { deadline: () => (tagDue() ? 0 : Infinity) })
    : feedFromTile(h, first, owed(h, spam, first), { at: BY_THE_CANNON, deadline });
  if (spam.stepOntoFirst) {
    yield* stepOntoFirst(h, spam);
  }
  yield* spamUntilDone(h, spam);
}

// only spam healers this close to the launcher
const AT_THE_CANNON = 5;

// if it's settled beside your tile, e.g. pocketed on (23,31), only click it on the way if that paths onto your tile,
// not (23,30)
function settledAtTheCannon(h: HealerApi, id: number): boolean {
  const healer = livingHealer(h, id);
  return (
    healer !== undefined &&
    sameTile(healer.nextPosition, healer.position) &&
    chebyshev(healer.position, WEST_LAUNCHER) <= AT_THE_CANNON &&
    (chebyshev(healer.position, BY_THE_CANNON) > 1 || pathsOntoTheTile(h, healer.position))
  );
}

// whether this is the closest side to feed it from, since that's where a click paths
function pathsOntoTheTile(h: HealerApi, { x, y }: Tile): boolean {
  const me = h.me.position;
  const sides = [tile(x - 1, y), tile(x + 1, y), tile(x, y - 1), tile(x, y + 1)].filter(
    (side) => h.game.isWalkable(side) && !sameTile(side, BY_THE_CANNON),
  );
  return sides.every((side) => chebyshev(me, BY_THE_CANNON) < chebyshev(me, side));
}

// fresh healers pick a target a tick after spawning
const PICK_TICKS = 2;

// healer isn't on anyone (e.g. it just sprayed), so it won't come to the cannon
function notComing(h: HealerApi, id: number): boolean {
  const healer = livingHealer(h, id);
  return healer !== undefined && luredTo(h, healer) === null && h.game.tick - healer.spawnedOn > PICK_TICKS;
}

function settledAway(h: HealerApi, id: number): boolean {
  const healer = livingHealer(h, id);
  return (
    healer !== undefined &&
    sameTile(healer.nextPosition, healer.position) &&
    chebyshev(healer.position, h.me.position) > 1
  );
}

// Fresh reserve that needs its first food: one coming in, or the last one if it's beside you on the meet tile. If the
// first reserve still needs food, only one that's coming beside you after `tagFrom`.
function freshToTag(h: HealerApi, spam: TenSpam): HealerView | undefined {
  if (!firstOwed(h, spam)) {
    const last = livingHealer(h, spam.last);
    const met = spam.meetLastOn !== null && last !== undefined && last.foodsEaten === 0 && beside(h, last);
    return freshComingIn(h, spam.first) ?? (met ? last : undefined);
  }
  if (h.time < spam.tagFrom - TICK / 2) {
    return undefined;
  }
  return h.game.healers.find(
    (healer) => healer.id > spam.first && !healer.dying && healer.foodsEaten === 0 && beside(h, healer),
  );
}

function firstOwed(h: HealerApi, spam: TenSpam): boolean {
  return spam.finishFirst && owed(h, spam, spam.first) > 0 && livingHealer(h, spam.first) !== undefined;
}

function owed(h: HealerApi, { codeFoods }: TenSpam, id: number): number {
  return hasDied(h, id) ? 0 : Math.max((codeFoods[id] ?? 0) - foodsEaten(h, id), 0);
}

function beside(h: HealerApi, healer: HealerView): boolean {
  return manhattan(healer.nextPosition, h.me.position) === 1;
}

// click a fresh reserve once it's this close, which moves you in to spam it
const MOVE_IN_REACH = 3;

// fresh reserve (not the first) that's following someone, still walking and in reach
function freshComingIn(h: HealerApi, first: number): HealerView | undefined {
  return h.game.healers.find(
    (healer) =>
      healer.id > first &&
      !healer.dying &&
      healer.foodsEaten === 0 &&
      luredTo(h, healer) !== null &&
      !sameTile(healer.nextPosition, healer.position) &&
      chebyshev(healer.position, h.me.position) <= MOVE_IN_REACH,
  );
}

// wait for the last reserve to pick a target, then step onto the first
function* stepOntoFirst(h: HealerApi, spam: TenSpam): ScriptSteps {
  const { first, lastPicked } = spam;
  if (owed(h, spam, first) > 0 || freshComingIn(h, first) !== undefined) {
    return;
  }
  yield* h.waitUntil(() => h.time >= lastPicked - TICK / 2 || freshComingIn(h, first) !== undefined);
  const reserve = livingHealer(h, first);
  if (
    freshComingIn(h, first) === undefined &&
    reserve !== undefined &&
    chebyshev(reserve.position, h.me.position) === 1
  ) {
    yield* h.walkTo(reserve.position);
  }
}

function* spamUntilDone(h: HealerApi, spam: TenSpam): ScriptSteps {
  const callLateSpawn = lateSpawnCaller(h, spam);
  let spammed: number | undefined = spam.first;
  while (h.game.healersOut < h.game.healersTotal || atTheCannon(h).length > 0) {
    callLateSpawn();
    const hiding = lateSpawnDue(h, spam);
    const move = hiding && seenBySpawn(h) ? BY_THE_CANNON : meetLastTile(h, spam);
    if (move !== undefined) {
      yield* h.startWalking(move);
      continue;
    }
    // keep spamming the same one while it still needs food, each switch costs a tick
    const extraFoods = spam.spareForLater === undefined || h.game.healersOut === h.game.healersTotal;
    spammed = stillSpammed(h, spam, spammed) ?? (extraFoods ? lastToDieAtTheCannon(h)?.id : undefined);
    yield* spammed === undefined || !mayFeed(h, spam, spammed, hiding) ? h.wait() : feedOnce(h, spam, spammed);
  }
}

// checks each tick whether the last reserve is late, and calls it
function lateSpawnCaller(h: HealerApi, { lastPicked, lateCall }: TenSpam): () => void {
  let called = false;
  return () => {
    if (!called && h.time >= lastPicked - TICK / 2 && h.game.healersOut < h.game.healersTotal) {
      h.chat(lateCall);
      called = true;
    }
  };
}

// living healers by the cannon. skip unfed ones still walking in, they get fed once in reach
function atTheCannon(h: HealerApi): HealerView[] {
  return h.game.healers.filter(
    (healer) =>
      !healer.dying &&
      chebyshev(healer.position, WEST_LAUNCHER) <= AT_THE_CANNON &&
      !(healer.foodsEaten === 0 && !sameTile(healer.nextPosition, healer.position)),
  );
}

// time to run from a reserve south of the cannon back out of healer spawn los
const LATE_SPAWN_HIDE = 1.8;

// whether a late reserve is about to spawn, or just did and hasn't picked a target
function lateSpawnDue(h: HealerApi, { lastPicked }: TenSpam): boolean {
  const { healersOut, healersTotal } = h.game;
  if (h.time < lastPicked - TICK / 2) {
    return false;
  }
  if (healersOut < healersTotal) {
    const nextSpawn = Math.ceil(h.time / SPAWN_INTERVAL_SECONDS) * SPAWN_INTERVAL_SECONDS;
    return nextSpawn - h.time <= LATE_SPAWN_HIDE + TICK / 2;
  }
  const last = h.game.healer(healersTotal);
  const sinceSpawn = h.time - Math.floor(h.time / SPAWN_INTERVAL_SECONDS + TICK / 2) * SPAWN_INTERVAL_SECONDS;
  return last !== undefined && luredTo(h, last) === null && last.foodsEaten === 0 && sinceSpawn <= PICK_TICKS * TICK;
}

// whether you're in healer spawn los, or about to be
function seenBySpawn(h: HealerApi): boolean {
  return h.game.healerSpawnCanSee(h.me.destination ?? h.me.position);
}

function meetLastTile(h: HealerApi, spam: TenSpam): Tile | undefined {
  return meetLastDue(h, spam) ? spam.meetLastOn! : undefined;
}

// go to the meet tile once the last reserve is this close to it
const MEET_REACH = 2;

function meetLastDue(h: HealerApi, { meetLastOn, last }: TenSpam): boolean {
  const reserve = livingHealer(h, last);
  return (
    meetLastOn !== null &&
    reserve !== undefined &&
    reserve.foodsEaten === 0 &&
    !sameTile(h.me.destination ?? h.me.position, meetLastOn) &&
    chebyshev(reserve.position, meetLastOn) <= MEET_REACH
  );
}

// Who to spam: a fresh one coming in, otherwise the same one as long as it still needs food and outlives the rest.
function stillSpammed(h: HealerApi, spam: TenSpam, spammed: number | undefined): number | undefined {
  const fresh = freshToTag(h, spam);
  if (fresh !== undefined) {
    return fresh.id;
  }
  if (firstOwed(h, spam)) {
    return spam.first;
  }
  return spammed !== undefined && owed(h, spam, spammed) > 0 && !outlived(h, spam, spammed) ? spammed : undefined;
}

// someone else at the cannon will die later than the last reserve, so feed them next
function outlived(h: HealerApi, spam: TenSpam, spammed: number): boolean {
  const last = lastToDieAtTheCannon(h);
  return spammed === spam.last && last !== undefined && last.id !== spammed && owed(h, spam, spammed) <= spam.spared;
}

// healer at the cannon that poison kills last
function lastToDieAtTheCannon(h: HealerApi): HealerView | undefined {
  const deaths = new Map(atTheCannon(h).map((healer) => [healer, deathTick(poisonEstimate(healer), h.game.tick)]));
  return [...deaths.keys()].sort((a, b) => deaths.get(b)! - deaths.get(a)!)[0];
}

// until the last reserve picks a target, only feed healers beside you
function mayFeed(h: HealerApi, { lastPicked }: TenSpam, id: number, hiding: boolean): boolean {
  const healer = livingHealer(h, id);
  const picked = !hiding && h.time >= lastPicked - TICK / 2;
  return healer !== undefined && (picked || chebyshev(healer.position, h.me.position) <= 1);
}

// feed it once, stop if another fresh reserve needs its first food
function* feedOnce(h: HealerApi, spam: TenSpam, id: number): ScriptSteps {
  const tick = h.game.tick;
  yield* feedUpTo(h, id, 1, { deadline: () => (switchDue(h, spam, id) ? 0 : Infinity) });
  if (h.game.tick === tick) {
    yield* h.wait();
  }
}

// another fresh reserve needs its first food, so switch to it
function switchDue(h: HealerApi, spam: TenSpam, feeding: number): boolean {
  const fresh = freshToTag(h, spam);
  return fresh !== undefined && fresh.id !== feeding;
}
