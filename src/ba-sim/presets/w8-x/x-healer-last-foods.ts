import type { HealerApi, HealerView, PoisonFood, ScriptSteps, Tile } from "../../core/api";
import { chebyshev, sameTile, tile } from "../../core/tile";
import { TICK, waveTick } from "../../core/time";
import { CANNON_CUBBY, EAST_LAUNCHER } from "../../tiles";
import { feedUpTo, guessPoison } from "../../utils/healer/healers";
import { deathTickAfter } from "../../utils/penance/reserves";
import { foodsEaten, livingHealer } from "../../utils/penance/last-seen";
import { luredOnto, luredOntoRole } from "../../utils/penance/healer-targets";
import { launcherDistance } from "../../utils/cannon/launcher-distance";
import { rpCalledBy } from "../../utils/calls/rp-lures";
import { stopWhen } from "../../utils/basics/each-tick";
import { CodedHealer } from "./x-coded-healer";
import type { XEightRestocked } from "./x-healer-restock";
import {
  codedFoods,
  BACK_BY,
  GOAL_END,
  LATE_END,
  MOST_LATE_FOODS,
  THIRTY,
  THIRTY_SIX,
  walkBack,
  type XEightWalkBack,
} from "./x-walk-back";

/** What to feed after the restock. */
export interface XEightLastFoods {
  readonly restocked: XEightRestocked;
  /** 36s's foods, 5 for 2x and 4 for 3x. */
  readonly thirtySixLast: number;
  /** Whether to come back to the cubby if you can make it by 54.0 (3x). */
  readonly toTheCubby: boolean;
  /** Healers left short in second call and how many they need, e.g. an 18s whose food went to the 36s. */
  readonly rps?: () => ReadonlyMap<number, number>;
}

// southeast of the cannon, out of the 54s's los. come back here after the restock
const OUT_OF_SPAWN_SIGHT = tile(42, 29);
// wait here if a healer is on the cubby
const BELOW_CUBBY = tile(42, 30);
const FIFTY_FOUR_SPAWN = waveTick(54.0);

/**
 * From the restock on: go back southeast of the cannon, watch for a 30s or 36s following you, then the last foods and
 * spam the 54s.
 * If the restock was late or a 30s or 36s is following you, forget 69.0 and play for a safe 72.0.
 */
export function* playXEightLastFoods(h: HealerApi, plan: XEightLastFoods): ScriptSteps {
  const back = plan.toTheCubby && h.tick + h.previewLandings(h.clicks.walk(CANNON_CUBBY)).length <= FIFTY_FOUR_SPAWN;
  const backTo = () => (!back ? OUT_OF_SPAWN_SIGHT : healerOn(h, CANNON_CUBBY) ? BELOW_CUBBY : CANNON_CUBBY);
  yield* feedRps(h, plan.rps, backTo);
  const walkedBack = yield* walkBack(h, plan.restocked, backTo);
  yield* feedLastFoods(h, { ...plan, ...walkedBack, backTo });
  for (const [id, foods] of plan.rps?.() ?? []) {
    yield* feedUpTo(h, id, foods, { food: guessPoison(h, plan.restocked.call) });
  }
}

function healerOn(h: HealerApi, at: Tile): boolean {
  return h.game.healers.some(({ dying, position }) => !dying && sameTile(position, at));
}

// Finish rps right after the restock, as long as you can still get out of the 54s's los before it spawns. Any foods
// left come last.
function* feedRps(h: HealerApi, rps: XEightLastFoods["rps"], backTo: () => Tile): ScriptSteps {
  const backInTime = () => FIFTY_FOUR_SPAWN - (h.previewLandings(h.clicks.walk(backTo())).length + 2);
  for (const [id, foods] of rps?.() ?? []) {
    yield* feedUpTo(h, id, foods, { deadline: () => backInTime() * TICK });
  }
}

interface LastFoods extends XEightLastFoods, XEightWalkBack {
  readonly backTo: () => Tile;
}

const FIFTY_FOUR_TARGETS = 54.6;
// tag by now, any later and it costs you the 54s's spam
const TAG_BY = 59.4;
// playing for 72.0, so the 54s can wait a bit longer
const SAFE_TAG_BY = 62.4;

/**
 * Whichever of the 30s and 36s is further from the cannon gets the code's last foods. The other takes most of the reds,
 * so just tag it. Then spam the 54s.
 * If you have wanderers, tag the other one, spam the 54s, then finish the wanderers for 72.0. Foods after the spam come
 * after main's stall, so you might have to guess the call.
 */
function* feedLastFoods(h: HealerApi, { wandering, safe, restocked, thirtySixLast, backTo }: LastFoods): ScriptSteps {
  yield* h.waitUntil(() => sameTile(h.me.position, backTo()) || h.time >= BACK_BY, Infinity);
  // 54s picks someone it can see as it spawns, should be main
  yield* h.waitUntilTime(FIFTY_FOUR_TARGETS);
  // "rp me" from 2a means they're bringing a 30s or 36s to the cannon, so 69.0 is out too
  const late = () => safe || wandering.length > 0 || rpCalledBy(h, "attacker");
  const goal = () => (late() ? LATE_END : GOAL_END);
  // feed whoever is further from the launcher, 30s if it's a tie
  const [coded, tagged] =
    fromLauncher(h, THIRTY_SIX) > fromLauncher(h, THIRTY) ? [THIRTY_SIX, THIRTY] : [THIRTY, THIRTY_SIX];
  const tags = tagsOwed(
    h,
    wandering.length > 0 ? [coded, tagged].filter((id) => !wandering.includes(id)) : [tagged],
    safe,
  );
  const foods = wandering.length > 0 ? 0 : lastCodeFoods(h, coded, thirtySixLast, goal());
  const codedHealer = new CodedHealer(h, coded, foods);
  // start on the 54s once it settles, finish the others after
  const comes = () => fiftyFourSettled(h);
  // if an attacker is bringing it to the cannon, you can't reach it until then
  if (!comingToTheCannon(h, coded)) {
    yield* stopWhen(comes, codedHealer.feed());
  }
  for (const [id, by] of tags) {
    yield* feedUpTo(h, id, by - foodsEaten(h, id), { deadline: safe ? SAFE_TAG_BY : TAG_BY });
  }
  const food = guessPoison(h, restocked.call);
  yield* spamFiftyFour(h, { coded: codedHealer, goal: goal(), food });
  for (const id of wandering) {
    yield* feedUpTo(h, id, codedFoods(h, id, MOST_LATE_FOODS, LATE_END), { food });
  }
  if (wandering.length === 0) {
    yield* codedHealer.feed(food);
  }
  for (const [id, by] of tags) {
    yield* feedUpTo(h, id, by - foodsEaten(h, id), { food });
  }
}

// distance from the launcher, reds go for the nearest
function fromLauncher(h: HealerApi, id: number): number {
  const healer = livingHealer(h, id);
  return healer === undefined ? Infinity : launcherDistance(healer.position, EAST_LAUNCHER);
}

const TAG = 1;

// How many foods each should have after its tag, or its full foods if playing for 72.0. If it's directly north of the
// cannon, reds kill it without a tag.
function tagsOwed(h: HealerApi, ids: readonly number[], safe: boolean): Map<number, number> {
  const foods = (id: number) => (safe ? codedFoods(h, id, MOST_LATE_FOODS, LATE_END) : TAG);
  return new Map(ids.filter((id) => !northOfCannon(h, id)).map((id) => [id, foodsEaten(h, id) + foods(id)]));
}

const NORTH_SIDE = { y: 36, fromX: 39, toX: 43 };

// right up against the north side of the cannon, where the reds land
function northOfCannon(h: HealerApi, id: number): boolean {
  const healer = livingHealer(h, id);
  const { x, y } = healer?.position ?? { x: 0, y: 0 };
  return healer !== undefined && y >= NORTH_SIDE.y && x >= NORTH_SIDE.fromX && x <= NORTH_SIDE.toX;
}

const THIRTY_FOODS = 4;

// code's foods for the 36s, or 4 for the 30s, stopping once it'll die by the goal
function lastCodeFoods(h: HealerApi, coded: number, thirtySixLast: number, goal: number): number {
  const [name, most] = coded === THIRTY_SIX ? ["36s", thirtySixLast] : ["30s", THIRTY_FOODS];
  h.note(`coded the ${name} after the restock`);
  return codedFoods(h, coded, most, goal);
}

const FIFTY_FOUR = 7;

// 54s is stuck on its lure spot, or sprayed its target. feed rps while it's still walking there
function fiftyFourSettled(h: HealerApi): boolean {
  const healer = livingHealer(h, FIFTY_FOUR);
  return healer !== undefined && (sameTile(healer.nextPosition, healer.position) || healer.sprayed !== null);
}

const RP_REACH = 5;

// an attacker is bringing it to the cannon, still out of your reach
function comingToTheCannon(h: HealerApi, id: number): boolean {
  const healer = livingHealer(h, id);
  return healer !== undefined && broughtByAttacker(h, healer) && chebyshev(healer.position, h.me.position) > RP_REACH;
}

// attackers and shooters share the launcher tile, "rp me" tells you it's on 2a
function broughtByAttacker(h: HealerApi, healer: HealerView): boolean {
  return rpCalledBy(h, "attacker") && luredOntoRole(h, healer, "attacker");
}

const BESIDE_LAUNCHER = 1;

// An attacker stands at the launcher with it. Don't chase one that they drag along while cleaning up.
function heldAtLauncher(h: HealerApi, healer: HealerView): boolean {
  const held = h.game
    .players("attacker")
    .some(({ position }) => chebyshev(position, EAST_LAUNCHER) <= BESIDE_LAUNCHER && luredOnto(h, healer, position));
  return held && rpCalledBy(h, "attacker") && sameTile(healer.position, healer.nextPosition);
}

interface Spam {
  readonly coded: CodedHealer;
  readonly goal: number;
  readonly food: () => PoisonFood;
}

// Spam the 54s once it settles. If an attacker holds the other healer in reach, feed that one first.
function* spamFiftyFour(h: HealerApi, { coded, goal, food }: Spam): ScriptSteps {
  yield* feedRpsUntilSettled(h, goal, food);
  const call = yield* h.hearCall();
  const spamBy = foodsEaten(h, FIFTY_FOUR) + codedFoods(h, FIFTY_FOUR, h.me.count(call), goal);
  const codedComes = () => {
    const healer = coded.owed;
    return healer !== undefined && heldAtLauncher(h, healer) && chebyshev(healer.position, h.me.position) <= RP_REACH;
  };
  while (yield* stopWhen(codedComes, feedUpTo(h, FIFTY_FOUR, spamBy - foodsEaten(h, FIFTY_FOUR)))) {
    yield* coded.feed(food);
  }
}

// beside the 54s's lure spot ne of the cannon, wait here to spam it
const SPAM_TILE = tile(43, 36);

// While the 54s walks to its lure spot, feed rps next to you, one at a time, whoever poison kills last. Otherwise wait
// beside the spot. Skip the 54s, and any rps that will die by the goal.
function* feedRpsUntilSettled(h: HealerApi, goal: number, food: () => PoisonFood): ScriptSteps {
  const gone = () => h.game.healersOut >= FIFTY_FOUR && livingHealer(h, FIFTY_FOUR) === undefined;
  const settled = () => fiftyFourSettled(h) || gone();
  const deaths = (healer: HealerView) => deathTickAfter(healer, 0, h.game.tick);
  while (!settled()) {
    const [rp] = h.game.healers
      .filter((healer) => !healer.dying && healer.id !== FIFTY_FOUR && deaths(healer) > goal)
      .filter((healer) => chebyshev(healer.position, h.me.position) <= RP_REACH)
      .sort((a, b) => deaths(b) - deaths(a));
    const tick = h.game.tick;
    if (rp === undefined && !sameTile(h.me.position, SPAM_TILE)) {
      yield* h.startWalking(SPAM_TILE);
      continue;
    }
    if (rp !== undefined) {
      yield* stopWhen(settled, feedUpTo(h, rp.id, 1, { food }));
    }
    // feed didn't start (e.g. out of food), so nothing used up the tick
    if (h.game.tick === tick) {
      yield* h.wait();
    }
  }
}
