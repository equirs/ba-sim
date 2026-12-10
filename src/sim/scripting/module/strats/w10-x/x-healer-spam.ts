import type { HealerApi, HealerView, ScriptSteps, Tile } from "../../core/api";
import { chebyshev, manhattan, sameTile, tile } from "../../core/tile";
import { TICK } from "../../core/time";
import { WEST_LAUNCHER } from "../../tiles";
import { feedFromTile } from "../healer/tile-feeding";
import { feedUpTo } from "../healer/healers";
import { deathTick, poisonEstimate } from "../penance/poison";
import { foodsEaten, hasDied, livingHealer } from "../penance/last-seen";

// W10 X. The healer player's spam of the reserves by the west cannon after the restock.

/** The reserves a W10 X healer player spams by the cannon, by spawn order. */
export interface TenSpam {
  /** The reserve the player waits beside the cannon for. */
  readonly first: number;
  /** The last reserve, which may go `spared` foods short of its code when another outlives it (user). */
  readonly last: number;
  readonly spared: number;
  /** The reserves' foods in the code. */
  readonly codeFoods: Readonly<Record<number, number>>;
  /** When the last reserve has picked a target. The player stays out of the spawn's sight until then. */
  readonly lastPicked: number;
  /** The team's heads up that a reserve missed its spawn (e.g. "60sp"). */
  readonly lateCall: string;
  /**
   * Whether the first reserve gets all its code foods before the others, past one food for each fresh one walking in.
   * Otherwise a fresh one takes over the spam (user).
   */
  readonly finishFirst: boolean;
  /** Whether the player steps onto the first reserve once its foods are in, so the next settles south of it (user). */
  readonly stepOntoFirst: boolean;
  /**
   * While the first reserve is owed foods, a fresh one's first food waits until then and for it to come beside the
   * player, which keeps the player on its tile (user: the 66s's 42s at 50.4).
   */
  readonly tagFrom: number;
  /** The tile the player meets the last reserve on, beside the one fed after it, so neither feed moves the player (user). */
  readonly meetLastOn: Tile | null;
  /** Whether foods past the codes wait for every reserve to be out, e.g. with a lone 36s at the cannon. */
  readonly spareForLater?: true;
}

/** X 69s's spam of the 42s, 48s and 54s. The 54s picks a target a tick after it spawns, and a late one comes at 60.0. */
export const SIXTY_NINE_SPAM: TenSpam = {
  first: 5,
  last: 7,
  // the 54s may go 2 short of its 10 (user's recording: 8)
  spared: 2,
  codeFoods: { 5: 8, 6: 8, 7: 10 },
  lastPicked: 54.6,
  lateCall: "60sp",
  finishFirst: false,
  stepOntoFirst: true,
  tagFrom: 0,
  meetLastOn: null,
};

// beside the first reserve's spot by the main on the ramp, out of the healer spawn's sight (recording)
const BY_THE_CANNON = tile(24, 31);
// a fresh reserve walking in this close gets a click, which moves the player in to spam it (user)
const MOVE_IN_REACH = 3;
// healers this close to the launcher are in the spam
const AT_THE_CANNON = 5;
// a fresh spawn picks a target a tick after it spawns
const PICK_TICKS = 2;
const SPAWN_EVERY = 6.0;
// the run from a reserve south of the cannon back out of the spawn's sight
const LATE_SPAWN_HIDE = 1.8;
// the last reserve this close to the tile the player meets it on sends the player there (user's 66s recording: 55.2)
const MEET_REACH = 2;

/**
 * Waits by the cannon for the first reserve to come beside and spams the reserves as they come in (user). A fresh later
 * reserve walking in within 3 tiles gets a food at once, which moves the player in, and then the code's foods. Between
 * them, and after, each food goes to the healer at the cannon that poison kills last. The player stays out of the
 * spawn's sight until the last reserve picks a target, and makes the late call when a reserve missed its spawn. Returns
 * once no healer at the cannon needs food and every reserve is out.
 */
export function* spamTenReserves(h: HealerApi, spam: TenSpam): ScriptSteps {
  const { first } = spam;
  // a first reserve to finish that already waits by the cannon gets a click on the way (user's 66s recording)
  const waiting = () => spam.finishFirst && settledAtTheCannon(h, first);
  yield* h.send(h.clicks.walk(BY_THE_CANNON));
  yield* h.waitUntil(() => sameTile(h.me.position, BY_THE_CANNON) || waiting());
  // one that settles off the player, e.g. north of the launcher, or follows no one, gets fed where it is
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

function* spamUntilDone(h: HealerApi, spam: TenSpam): ScriptSteps {
  const callLateSpawn = lateSpawnCaller(h, spam);
  let spammed: number | undefined = spam.first;
  while (h.game.healersOut < h.game.healersTotal || atTheCannon(h).length > 0) {
    callLateSpawn();
    const hiding = lateSpawnDue(h, spam);
    const move = hiding && seenBySpawn(h) ? BY_THE_CANNON : meetLastTile(h, spam);
    if (move !== undefined) {
      yield* h.send(h.clicks.walk(move));
      continue;
    }
    // one picked as dying last keeps the spam while it's owed code foods, since each switch costs a tick
    const extraFoods = spam.spareForLater === undefined || h.game.healersOut === h.game.healersTotal;
    spammed = stillSpammed(h, spam, spammed) ?? (extraFoods ? lastToDieAtTheCannon(h)?.id : undefined);
    yield* spammed === undefined || !mayFeed(h, spam, spammed, hiding) ? h.wait() : feedOnce(h, spam, spammed);
  }
}

// returns a check that makes the late call once the last reserve is late
function lateSpawnCaller(h: HealerApi, { lastPicked, lateCall }: TenSpam): () => void {
  let called = false;
  return () => {
    if (!called && h.time >= lastPicked - TICK / 2 && h.game.healersOut < h.game.healersTotal) {
      h.chat(lateCall);
      called = true;
    }
  };
}

// the reserve to spam: a fresh one coming in, else the one spammed while it's owed code foods and outlives the rest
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

// a food on the healer, stopped when another fresh reserve is due its first
function* feedOnce(h: HealerApi, spam: TenSpam, id: number): ScriptSteps {
  const tick = h.game.tick;
  yield* feedUpTo(h, id, 1, { deadline: () => (switchDue(h, spam, id) ? 0 : Infinity) });
  if (h.game.tick === tick) {
    yield* h.wait();
  }
}

function owed(h: HealerApi, { codeFoods }: TenSpam, id: number): number {
  return hasDied(h, id) ? 0 : Math.max((codeFoods[id] ?? 0) - foodsEaten(h, id), 0);
}

// a fresh reserve after the first, following a player and still walking, within reach
function freshComingIn(h: HealerApi, first: number): HealerView | undefined {
  return h.game.healers.find(
    (healer) =>
      healer.id > first &&
      !healer.dying &&
      healer.foodsEaten === 0 &&
      healer.target?.kind === "player" &&
      !sameTile(healer.nextPosition, healer.position) &&
      chebyshev(healer.position, h.me.position) <= MOVE_IN_REACH,
  );
}

// whether another fresh reserve is due its first food, which takes the spam over
function switchDue(h: HealerApi, spam: TenSpam, feeding: number): boolean {
  const fresh = freshToTag(h, spam);
  return fresh !== undefined && fresh.id !== feeding;
}

function firstOwed(h: HealerApi, spam: TenSpam): boolean {
  return spam.finishFirst && owed(h, spam, spam.first) > 0 && livingHealer(h, spam.first) !== undefined;
}

// the fresh reserve due its first food: one coming in, or an unfed last reserve beside the player where it meets it.
// While the first is owed, it's an unfed one coming beside from `tagFrom` on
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

function beside(h: HealerApi, healer: HealerView): boolean {
  return manhattan(healer.nextPosition, h.me.position) === 1;
}

// whether the unfed last reserve walks up near the tile the player meets it on, with the player elsewhere
function seenBySpawn(h: HealerApi): boolean {
  return h.game.healerSpawnCanSee(h.me.destination ?? h.me.position);
}

function meetLastTile(h: HealerApi, spam: TenSpam): Tile | undefined {
  return meetLastDue(h, spam) ? spam.meetLastOn! : undefined;
}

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

// until the last reserve picks its target, the player only feeds healers beside it, so it stays out of the spawn's sight
function mayFeed(h: HealerApi, { lastPicked }: TenSpam, id: number, hiding: boolean): boolean {
  const healer = livingHealer(h, id);
  const picked = !hiding && h.time >= lastPicked - TICK / 2;
  return healer !== undefined && (picked || chebyshev(healer.position, h.me.position) <= 1);
}

// whether a reserve that missed its spawn comes at the next one soon, or just came and has yet to pick, so the player
// stays out of the spawn's sight and the 60s can't pick it (user)
function lateSpawnDue(h: HealerApi, { lastPicked }: TenSpam): boolean {
  const { healersOut, healersTotal } = h.game;
  if (h.time < lastPicked - TICK / 2) {
    return false;
  }
  if (healersOut < healersTotal) {
    const nextSpawn = Math.ceil(h.time / SPAWN_EVERY) * SPAWN_EVERY;
    return nextSpawn - h.time <= LATE_SPAWN_HIDE + TICK / 2;
  }
  const last = h.game.healer(healersTotal);
  const sinceSpawn = h.time - Math.floor(h.time / SPAWN_EVERY + TICK / 2) * SPAWN_EVERY;
  return last !== undefined && last.target === null && last.foodsEaten === 0 && sinceSpawn <= PICK_TICKS * TICK;
}

// the living healers by the cannon, leaving out unfed ones still walking in, which get fed once in reach
function atTheCannon(h: HealerApi): HealerView[] {
  return h.game.healers.filter(
    (healer) =>
      !healer.dying &&
      chebyshev(healer.position, WEST_LAUNCHER) <= AT_THE_CANNON &&
      !(healer.foodsEaten === 0 && !sameTile(healer.nextPosition, healer.position)),
  );
}

// the healer at the cannon that poison kills last, which outlives the others' eggs and food (user)
function lastToDieAtTheCannon(h: HealerApi): HealerView | undefined {
  const deaths = new Map(atTheCannon(h).map((healer) => [healer, deathTick(poisonEstimate(healer), h.game.tick)]));
  return [...deaths.keys()].sort((a, b) => deaths.get(b)! - deaths.get(a)!)[0];
}

// one settled beside the player's tile, e.g. pocketed on (23,31), gets a click on the way only when it paths onto the
// tile, never to (23,30) (user)
function settledAtTheCannon(h: HealerApi, id: number): boolean {
  const healer = livingHealer(h, id);
  return (
    healer !== undefined &&
    sameTile(healer.nextPosition, healer.position) &&
    chebyshev(healer.position, WEST_LAUNCHER) <= AT_THE_CANNON &&
    (chebyshev(healer.position, BY_THE_CANNON) > 1 || pathsOntoTheTile(h, healer.position))
  );
}

// whether the tile is strictly the nearest side to feed the healer from, where a feed click paths
function pathsOntoTheTile(h: HealerApi, { x, y }: Tile): boolean {
  const me = h.me.position;
  const sides = [tile(x - 1, y), tile(x + 1, y), tile(x, y - 1), tile(x, y + 1)].filter(
    (side) => h.game.isWalkable(side) && !sameTile(side, BY_THE_CANNON),
  );
  return sides.every((side) => chebyshev(me, BY_THE_CANNON) < chebyshev(me, side));
}

function settledAway(h: HealerApi, id: number): boolean {
  const healer = livingHealer(h, id);
  return (
    healer !== undefined &&
    sameTile(healer.nextPosition, healer.position) &&
    chebyshev(healer.position, h.me.position) > 1
  );
}

// whether the healer follows no player, e.g. after spraying one, so it won't come to the cannon
function notComing(h: HealerApi, id: number): boolean {
  const healer = livingHealer(h, id);
  return healer !== undefined && healer.target?.kind !== "player" && h.game.tick - healer.spawnedOn > PICK_TICKS;
}

// waits for the last reserve to pick, then steps onto the first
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

// whether a healer at the cannon dies later than the last reserve, by poison, so it takes the next food (user)
function outlived(h: HealerApi, spam: TenSpam, spammed: number): boolean {
  const last = lastToDieAtTheCannon(h);
  return spammed === spam.last && last !== undefined && last.id !== spammed && owed(h, spam, spammed) <= spam.spared;
}
