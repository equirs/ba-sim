import type { HealerApi, HealerView, PoisonFood, ScriptSteps, Tile } from "../../core/api";
import { chebyshev, sameTile, tile } from "../../core/tile";
import { TICK, waveTick } from "../../core/time";
import { EAST_LAUNCHER } from "../../tiles";
import { feedUpTo, guessPoison } from "../../utils/healer/healers";
import { deathAfter } from "../../utils/penance/reserves";
import { foodsEaten, livingHealer } from "../../utils/penance/last-seen";
import { luredOntoRole } from "../../utils/penance/healer-targets";
import { launcherDistance } from "../../utils/cannon/launcher-distance";
import { rpCalledBy } from "../../utils/calls/rp-lures";
import { stopWhen } from "../../utils/basics/each-tick";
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

const FIFTY_FOUR = 7;
// south-east of the cannon, out of the 54s spawn's sight, where the player comes back to after the restock
const OUT_OF_SPAWN_SIGHT = tile(42, 29);
// The cubby, out of the 54s spawn's sight and nearer the rps at the cannon, for a player back by the spawn; below it
// when a healer stands on it
const CUBBY = tile(42, 31);
const BELOW_CUBBY = tile(42, 30);
const FIFTY_FOUR_SPAWN = waveTick(54.0);
const FIFTY_FOUR_TARGETS = 54.6;
const THIRTY_FOODS = 4;
const RP_REACH = 5;
const TAG = 1;
// a tag left until the 54s comes in would cost its spam
const TAG_BY = 59.4;
// with the safe end, the 54s's spam can start a little later
const SAFE_TAG_BY = 62.4;
// beside the 54s's lure spot, north-east of the cannon, where the player waits to spam it
const SPAM_TILE = tile(43, 36);
const NORTH_SIDE = { y: 36, fromX: 39, toX: 43 };

/** The W8 X healer's code for its last foods. */
export interface XEightLastFoods {
  readonly restocked: XEightRestocked;
  /** The 36s's code foods: 5 in the 2x code, 4 in the 3x. */
  readonly thirtySixLast: number;
  /** Whether the player comes back to the cubby when the restock leaves time to be there by 54.0 (3x code). */
  readonly toTheCubby: boolean;
  /** The healers left short in the second call, by the foods they're owed, e.g. an 18s whose food went to the 36s. */
  readonly rps?: () => ReadonlyMap<number, number>;
}

/**
 * Plays the W8 X healer from the restock: back south-east of the cannon, watching for a 30s or 36s that followed the
 * player, then the code's last foods and the 54s's spam. After a late restock, or with a 30s or 36s following, it gives
 * up on 69.0 for a safe 72.0.
 */
export function* playXEightLastFoods(h: HealerApi, plan: XEightLastFoods): ScriptSteps {
  const back = plan.toTheCubby && h.tick + h.previewLandings(h.clicks.walk(CUBBY)).length <= FIFTY_FOUR_SPAWN;
  const backTo = () => (!back ? OUT_OF_SPAWN_SIGHT : healerOn(h, CUBBY) ? BELOW_CUBBY : CUBBY);
  yield* feedRps(h, plan.rps, backTo);
  const walkedBack = yield* walkBack(h, plan.restocked, backTo);
  yield* feedLastFoods(h, { ...plan, ...walkedBack, backTo });
  for (const [id, foods] of plan.rps?.() ?? []) {
    yield* feedUpTo(h, id, foods, { food: guessPoison(h, plan.restocked.call) });
  }
}

// Feeds the rps their owed foods right after the restock, while the player can still get back out of the 54s spawn's
// sight by its spawn. Any foods left come last.
function* feedRps(h: HealerApi, rps: XEightLastFoods["rps"], backTo: () => Tile): ScriptSteps {
  const backInTime = () => FIFTY_FOUR_SPAWN - (h.previewLandings(h.clicks.walk(backTo())).length + 2);
  for (const [id, foods] of rps?.() ?? []) {
    yield* feedUpTo(h, id, foods, { deadline: () => backInTime() * TICK });
  }
}

// how far a healer is from the launcher, which shoots reds at the nearest
function fromLauncher(h: HealerApi, id: number): number {
  const healer = livingHealer(h, id);
  return healer === undefined ? Infinity : launcherDistance(healer.position, EAST_LAUNCHER);
}

interface LastFoods extends XEightLastFoods, XEightWalkBack {
  readonly backTo: () => Tile;
}

/**
 * Feeds the code's last foods to whichever of the 30s and 36s is farther from the cannon. The other, nearest the
 * launcher, takes most of the reds, so it only gets a tag. Then spams the 54s. With wanderers, it tags the other one
 * and spams the 54s first, then finishes the wanderers for 72.0. Foods after the spam come after the cape's stall, so
 * the player guesses a changed call.
 */
function* feedLastFoods(h: HealerApi, { wandering, safe, restocked, thirtySixLast, backTo }: LastFoods): ScriptSteps {
  yield* h.waitUntil(() => sameTile(h.me.position, backTo()) || h.time >= BACK_BY, Infinity);
  // the 54s picks a player it sees as it spawns, which should be the main
  yield* h.waitUntilTime(FIFTY_FOUR_TARGETS);
  // the 2nd attacker's "rp me" for a 30s or 36s it brings to the cannon rules out 69.0 too
  const late = () => safe || wandering.length > 0 || rpCalledBy(h, "attacker");
  const goal = () => (late() ? LATE_END : GOAL_END);
  // the one farther from the launcher gets the code, the 30s on a tie
  const [coded, tagged] =
    fromLauncher(h, THIRTY_SIX) > fromLauncher(h, THIRTY) ? [THIRTY_SIX, THIRTY] : [THIRTY, THIRTY_SIX];
  const tags = tagsOwed(
    h,
    wandering.length > 0 ? [coded, tagged].filter((id) => !wandering.includes(id)) : [tagged],
    safe,
  );
  const foods = wandering.length > 0 ? 0 : lastCodeFoods(h, coded, thirtySixLast, goal());
  const codedBy = foodsEaten(h, coded) + foods;
  // the 54s's spam starts once it settles, and the others get the rest after it
  const comes = () => fiftyFourSettled(h);
  // an attacker bringing the coded healer to the cannon keeps it from the player until then
  if (!comingToTheCannon(h, coded)) {
    yield* stopWhen(comes, feedUpTo(h, coded, foods));
  }
  for (const [id, by] of tags) {
    yield* feedUpTo(h, id, by - foodsEaten(h, id), { deadline: safe ? SAFE_TAG_BY : TAG_BY });
  }
  const food = guessPoison(h, restocked.call);
  yield* spamFiftyFour(h, { coded, codedBy, goal: goal(), food });
  for (const id of wandering) {
    yield* feedUpTo(h, id, codedFoods(h, id, MOST_LATE_FOODS, LATE_END), { food });
  }
  if (wandering.length === 0) {
    yield* feedUpTo(h, coded, codedBy - foodsEaten(h, coded), { food });
  }
  for (const [id, by] of tags) {
    yield* feedUpTo(h, id, by - foodsEaten(h, id), { food });
  }
}

// the code's foods for the 36s, or the 30s's 4, as many as it needs to die by the goal
function lastCodeFoods(h: HealerApi, coded: number, thirtySixLast: number, goal: number): number {
  const [name, most] = coded === THIRTY_SIX ? ["36s", thirtySixLast] : ["30s", THIRTY_FOODS];
  h.note(`coded the ${name} after the restock`);
  return codedFoods(h, coded, most, goal);
}

// The foods each healer should have eaten with its tag, or by the safe end's full foods. The reds kill one directly
// north of the cannon without a tag.
function tagsOwed(h: HealerApi, ids: readonly number[], safe: boolean): Map<number, number> {
  const foods = (id: number) => (safe ? codedFoods(h, id, MOST_LATE_FOODS, LATE_END) : TAG);
  return new Map(ids.filter((id) => !northOfCannon(h, id)).map((id) => [id, foodsEaten(h, id) + foods(id)]));
}

interface Spam {
  readonly coded: number;
  readonly codedBy: number;
  readonly goal: number;
  readonly food: () => PoisonFood;
}

// Spams the 54s once it settles, breaking off for the coded healer's foods as an attacker brings it in reach
function* spamFiftyFour(h: HealerApi, { coded, codedBy, goal, food }: Spam): ScriptSteps {
  yield* feedRpsUntilSettled(h, goal, food);
  const call = yield* h.hearCall();
  const spamBy = foodsEaten(h, FIFTY_FOUR) + codedFoods(h, FIFTY_FOUR, h.me.count(call), goal);
  const codedComes = () => {
    const healer = livingHealer(h, coded);
    return (
      healer !== undefined &&
      foodsEaten(h, coded) < codedBy &&
      broughtByAttacker(h, healer) &&
      chebyshev(healer.position, h.me.position) <= RP_REACH
    );
  };
  while (yield* stopWhen(codedComes, feedUpTo(h, FIFTY_FOUR, spamBy - foodsEaten(h, FIFTY_FOUR)))) {
    yield* feedUpTo(h, coded, codedBy - foodsEaten(h, coded), { food });
  }
}

// whether an attacker lures the healer, out of the player's reach, as it heads for the cannon
function comingToTheCannon(h: HealerApi, id: number): boolean {
  const healer = livingHealer(h, id);
  return healer !== undefined && broughtByAttacker(h, healer) && chebyshev(healer.position, h.me.position) > RP_REACH;
}

// The attackers share the launcher's tile with the shooters, so the 2nd attacker's "rp me" tells its lure apart
function broughtByAttacker(h: HealerApi, healer: HealerView): boolean {
  return rpCalledBy(h, "attacker") && luredOntoRole(h, healer, "attacker");
}

// Feeds the rps by the player, one food at a time to the one poison kills last, while the 54s paths to its lure spot,
// and waits beside that spot otherwise. The 54s and rps poison kills by the goal are left out.
function* feedRpsUntilSettled(h: HealerApi, goal: number, food: () => PoisonFood): ScriptSteps {
  const gone = () => h.game.healersOut >= FIFTY_FOUR && livingHealer(h, FIFTY_FOUR) === undefined;
  const settled = () => fiftyFourSettled(h) || gone();
  const deaths = (healer: HealerView) => deathAfter(healer, 0, h.game.tick);
  while (!settled()) {
    const [rp] = h.game.healers
      .filter((healer) => !healer.dying && healer.id !== FIFTY_FOUR && deaths(healer) > goal)
      .filter((healer) => chebyshev(healer.position, h.me.position) <= RP_REACH)
      .sort((a, b) => deaths(b) - deaths(a));
    const tick = h.game.tick;
    if (rp === undefined && !sameTile(h.me.position, SPAM_TILE)) {
      yield* h.send(h.clicks.walk(SPAM_TILE));
      continue;
    }
    if (rp !== undefined) {
      yield* stopWhen(settled, feedUpTo(h, rp.id, 1, { food }));
    }
    // e.g. none of the food left ends the feed at once
    if (h.game.tick === tick) {
      yield* h.wait();
    }
  }
}

// Whether the 54s has settled on its lure spot (its next step is blocked) or sprayed its target. The player feeds the
// rps while it paths there.
function fiftyFourSettled(h: HealerApi): boolean {
  const healer = livingHealer(h, FIFTY_FOUR);
  return healer !== undefined && (sameTile(healer.nextPosition, healer.position) || healer.sprayed !== null);
}

// whether the healer stands against the cannon's north side, where the reds land
function northOfCannon(h: HealerApi, id: number): boolean {
  const healer = livingHealer(h, id);
  const { x, y } = healer?.position ?? { x: 0, y: 0 };
  return healer !== undefined && y >= NORTH_SIDE.y && x >= NORTH_SIDE.fromX && x <= NORTH_SIDE.toX;
}

function healerOn(h: HealerApi, at: Tile): boolean {
  return h.game.healers.some(({ dying, position }) => !dying && sameTile(position, at));
}
