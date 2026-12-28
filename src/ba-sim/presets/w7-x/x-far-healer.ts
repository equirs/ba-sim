import type { HealerApi, HealerView, ScriptSteps } from "../../core/api";
import { chebyshev } from "../../core/tile";
import { TICK, waveTick } from "../../core/time";
import { stopWhen } from "../../utils/basics/each-tick";
import { lastChat } from "../../utils/calls/chat-calls";
import type { CodePlay, CodeStep } from "../../utils/healer/code-steps";
import { playCode } from "../../utils/healer/healer-codes";
import { feedUpTo } from "../../utils/healer/healers";
import { isWandering } from "../../utils/penance/healer-targets";
import { foodsEaten, livingHealer } from "../../utils/penance/last-seen";
import { deathTick, regenOn, type PoisonTracker } from "../../utils/penance/poison";

const [FORTY_TWO, FIFTY_FOUR] = [5, 7];

/**
 * Plays the reserves' steps. If the 48s wanders off and won't die on time, leaves the 54s early for it, so it gets its
 * food before the call changes. Leaves a 42s that spawned on time to the reds.
 */
export function* playXSevenReserves(
  h: HealerApi,
  play: CodePlay,
  steps: readonly CodeStep[],
  fortyTwoOnTime: boolean,
): ScriptSteps {
  const spam: Spam = {
    tracker: play.tracker,
    pinned: FIFTY_FOUR,
    owed: () => (play.foods.get(FIFTY_FOUR) ?? 0) - foodsEaten(h, FIFTY_FOUR),
    skip: ({ id }) => fortyTwoOnTime && id === FORTY_TWO,
    endTick: play.endTick,
    callChange: () => callChange(h, play),
  };
  let trip: FarTrip | null = null;
  const leave = () => foodsEaten(h, FIFTY_FOUR) > 0 && (trip = farTrip(h, spam)) !== null;
  let left = steps;
  while (yield* stopWhen(leave, playCode(h, play, left))) {
    const { id, foods } = trip!;
    h.note(`left the 54s for healer ${id}`);
    yield* feedUpTo(h, id, foods, { deadline: () => (callChange(h, play) - 1) * TICK });
    // then catch up whoever's left
    left = steps.slice(-1);
  }
}

// When the call changes. Before main capes, that's the end healer called.
function callChange(h: HealerApi, { endTick }: CodePlay): number {
  if (h.game.stallEndsOn !== null) {
    return h.game.nextCallChangeTick;
  }
  const late = lastChat(h, /\+$/, { role: "healer" });
  return Math.max(
    h.game.nextCallChangeTick,
    endTick,
    late === undefined ? 0 : waveTick(Number(late.text.slice(0, -1))),
  );
}

/** The healer you're spamming, and which others you may need to leave it for. */
interface Spam {
  readonly tracker: PoisonTracker;
  /** Spawn order of the one you're spamming. */
  readonly pinned: number;
  /** How many more foods it's owed. */
  readonly owed: () => number;
  /** Healers to leave alone, e.g. the 42s while it takes reds. */
  readonly skip: (healer: HealerView) => boolean;
  /** Healers that die by this tick don't need more food. */
  readonly endTick: number;
  /** The tick the call changes, once the main's cape ends. You're out of the called food after that. */
  readonly callChange: () => number;
}

/** Which far healer to feed, and how many foods. */
interface FarTrip {
  readonly id: number;
  readonly foods: number;
}

// closer ones get fed from where you stand
const FAR = 4;
const MOST_FOODS = 12;
// it keeps walking, so you spend about this many extra ticks catching it, and only land a food every other tick
const CATCH_TICKS = 2;
const FOOD_TICKS = 2;

/**
 * Returns the far healer to feed now, or null to keep spamming. Go once that ends the wave sooner than finishing the
 * pinned one first, since a far healer needs all its foods before the call changes.
 */
function farTrip(h: HealerApi, spam: Spam): FarTrip | null {
  const far = lastFarDeath(h, spam);
  if (far === undefined) {
    return null;
  }
  const owed = Math.min(spam.owed(), carried(h));
  const plans = Array.from({ length: owed + 1 }, (_, first) => planTrip(h, spam, far, first));
  const [leaving, finishing] = [plans[0]!, plans.at(-1)!];
  const soonest = Math.min(...plans.map(({ end }) => end));
  return owed > 0 && leaving.foods > 0 && leaving.end < finishing.end && leaving.end <= soonest
    ? { id: far.id, foods: leaving.foods }
    : null;
}

// the far healer's foods and when both are dead, if you give the pinned one `first` more foods and then walk over
function planTrip(h: HealerApi, spam: Spam, far: HealerView, first: number): { foods: number; end: number } {
  const now = h.game.tick;
  const pinned = livingHealer(h, spam.pinned);
  const arrive = now + first + h.previewLandings(h.clicks.walk(far.position)).length + CATCH_TICKS;
  const most = Math.min(carried(h) - first, Math.floor((spam.callChange() - arrive) / FOOD_TICKS), MOST_FOODS);
  let best = { foods: 0, end: deathOf(h, spam, far) };
  for (let foods = 1; foods <= most; foods++) {
    const end = deathOf(h, spam, far, { foods, from: arrive, every: FOOD_TICKS });
    best = end < best.end ? { foods, end } : best;
  }
  const pinnedDies = pinned === undefined ? now : deathOf(h, spam, pinned, { foods: first, from: now, every: 1 });
  return { foods: best.foods, end: Math.max(pinnedDies, best.end, spam.endTick) };
}

// when the healer dies if the foods land after `from`, one every `every` ticks
function deathOf(
  { game }: HealerApi,
  { tracker }: Spam,
  healer: HealerView,
  { foods, from, every } = { foods: 0, from: 0, every: 1 },
): number {
  const fedOn = Array.from({ length: foods }, (_, i) => from + 1 + i * every);
  return deathTick(tracker.estimate(healer), game.tick, (tick) => regenOn(healer, tick), fedOn);
}

// the far healer that poison kills last, if it dies too late
function lastFarDeath(h: HealerApi, spam: Spam): HealerView | undefined {
  const late = h.game.healers.filter(
    (healer) =>
      healer.id !== spam.pinned &&
      !healer.dying &&
      !spam.skip(healer) &&
      isWandering(h, healer) &&
      chebyshev(healer.position, h.me.position) >= FAR &&
      deathOf(h, spam, healer) > spam.endTick,
  );
  return late.sort((a, b) => deathOf(h, spam, b) - deathOf(h, spam, a))[0];
}

function carried(h: HealerApi): number {
  return h.heard === null ? 0 : h.me.count(h.heard);
}
