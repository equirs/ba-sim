import { collectorScript, tile, type CollectorApi, type EggItem, type ScriptSteps, type Tile } from "ba-sim";
import { chebyshev, sameTile, TICK, eachTick } from "ba-sim/utils/basics";
import { heardChat, NUFF_CALL } from "ba-sim/utils/calls";
import {
  groundEggs,
  launcherTarget,
  EAST_SIDE_CANNON,
  fetchEggsForLeftovers,
  lastRunnerWanders,
} from "ba-sim/utils/cannon";
import { deathTick, livingHealer, poisonTracker, regenOn, type PoisonTracker } from "ba-sim/utils/penance";
import {
  badBlue,
  COLL_RENDER,
  mainRenders,
  mayLeaveCannon,
  playBadBlueColl,
  rpOnMe,
  TWO_A_RENDER,
} from "ba-sim/presets";
import { EAST_HOPPER, EAST_LAUNCHER } from "ba-sim/tiles";
import { FIRST_CALL_CHANGE, eggFlightTicks } from "ba-sim/mechanics";

const PLANNED_END = 78.0;

/**
 * Lure the 6s, 18s and 24s east of trap. Grab a blue from a runner's death there, in first or second call, and load the
 * east hopper (leave x=47 at 28.8 at the earliest).
 * Shoot the 6s as it dies to make a zombie, which dies again with the rest. Then render runners from the cannon.
 */
export default collectorScript({
  id: "w9-blue-coll",
  name: "Blue coll",
  role: "collector",
  waves: [9],
  formats: ["DuoAtt"],
  *run(c) {
    c.keepCalling();
    // count healer splats to know when the 6s dies
    const tracker = poisonTracker();
    const chat = eggChat(c);
    yield* eachTick(
      () => {
        tracker.update(c.game.tick, c.game.healers);
        chat.check();
      },
      play(c, tracker, chat),
    );
    // still calls after the last click, e.g. checking for a zombie after the shot
    yield* eachTick(chat.check, c.waitUntil(chat.settled, Infinity));
    // every kill is planned up to here, but a runner 9 that wanders needs reds. don't pull an rp off the platform
    const needsReds = () => lastRunnerWanders(c) && rpOnMe(c) === undefined;
    yield* c.waitUntil(() => c.time >= PLANNED_END - TICK / 2 || needsReds(), Infinity);
    yield* fetchEggsForLeftovers(c, EAST_SIDE_CANNON);
  },
});

/** What to call in friends chat. */
interface EggChat {
  /** Types the first egg call (e.g. "b1"), and "no b" if neither of the first two is blue. */
  readonly check: () => void;
  /** Types "bad" if there's no zombie within a few ticks of the shot. */
  readonly expectZombie: () => void;
  /** Whether there's nothing left to call. */
  readonly settled: () => boolean;
}

// how long after the shot the zombie shows up
const ZOMBIE_WITHIN = 3;

function eggChat(c: CollectorApi): EggChat {
  let first: EggItem | null = null;
  let changed = false;
  let secondHeard = false;
  let zombieBy: number | null = null;
  // no call right after it changes, which a stall can push past 30.6 (e.g. main's Nuff's)
  const typeCalls = () => {
    const egg = c.heard;
    if (first === null && egg !== null) {
      first = egg;
      c.chat(`${egg[0]}1`);
    } else if (first !== null && egg === null) {
      changed = true;
    } else if (changed && !secondHeard && egg !== null) {
      secondHeard = true;
      if (first !== "blue-egg" && egg !== "blue-egg") {
        c.chat("no b");
      }
    }
  };
  const watchZombie = () => {
    const zombie = c.game.healers.some(({ zombie }) => zombie);
    if (zombieBy !== null && (zombie || c.game.tick >= zombieBy)) {
      zombieBy = null;
      if (!zombie) {
        c.chat("bad");
      }
    }
  };
  return {
    check: () => {
      typeCalls();
      watchZombie();
    },
    expectZombie: () => {
      zombieBy = c.game.tick + ZOMBIE_WITHIN;
    },
    settled: () => secondHeard && zombieBy === null,
  };
}

// east of trap, 6s, 18s and 24s see you here
const LURE_TILE = tile(47, 34);
// south of trap, out of the 12s and 30s's los
const HIDE_TILE = tile(47, 29);
const HIDE_AT = 6.0;
const BACK_AT = 13.2;
const LEAVE_AT = 28.8;

function* play(c: CollectorApi, tracker: PoisonTracker, chat: EggChat): ScriptSteps {
  yield* c.startWalking(LURE_TILE);
  yield* c.waitUntilTime(HIDE_AT);
  yield* c.startWalking(HIDE_TILE);
  yield* c.waitUntilTime(BACK_AT);
  yield* c.startWalking(LURE_TILE);
  const firstEgg = yield* c.hearCall();
  if (firstEgg === "blue-egg") {
    yield* takeEgg(c, "blue-egg", () => c.time >= FIRST_CALL_CHANGE, true);
    // get out of the 30s's los so it doesn't lure on you
    yield* c.startWalking(HIDE_TILE);
    // leaving x=47 sooner drags your healers into the cubby (42,31), where they're awkward to rp. you want them on the
    // east wall of the cannon (43,33)
    yield* c.waitUntilTime(LEAVE_AT);
  } else {
    yield* waitForSecondBlue(c, firstEgg);
  }
  const noBlue = firstEgg !== "blue-egg" && c.heard !== null && c.heard !== "blue-egg";
  if (noBlue || badBlue(c)) {
    yield* playBadBlueColl(c);
    return;
  }
  if (c.me.bagEggs + c.me.count("blue-egg") === 0) {
    c.note("no blue egg");
    if (firstEgg === "blue-egg" || c.heard === "blue-egg") {
      chat.expectZombie();
    }
    yield* renderAndLead(c);
    return;
  }
  // hopper takes eggs from the bag first, so take out the first call's egg before loading the blue
  if (c.me.bagEggs > 0 && c.me.count("blue-egg") > 0) {
    yield* c.send(c.clicks.emptyBag());
  }
  yield* c.send(c.clicks.loadHopper(EAST_HOPPER));
  yield* c.waitUntil(() => c.me.bagEggs + c.me.count("blue-egg") === 0);
  yield* c.send(c.clicks.openLauncher(EAST_LAUNCHER));
  yield* c.waitUntil(() => c.me.launcherOpen || c.me.idle);
  yield* shootSix(c, tracker);
  chat.expectZombie();
  yield* renderAndLead(c);
}

// blues from the first runners drop by trap
const EGGS_EAST_OF = 44;

/**
 * Grab the nearest egg of this kind by trap. If you have zombie hand and it's beside you, use that so you don't step
 * off and your healers stay stuck on the north wall.
 */
function* takeEgg(c: CollectorApi, kind: EggItem, done: () => boolean, zombieHand: boolean): ScriptSteps {
  const held = () => c.me.bagEggs + c.me.count(kind);
  const start = held();
  while (held() === start && !done()) {
    const [spot] = groundEggs(c, kind)
      .filter(({ x }) => x >= EGGS_EAST_OF)
      .sort((a, b) => chebyshev(a, c.me.position) - chebyshev(b, c.me.position));
    if (spot === undefined) {
      yield* c.wait();
    } else if (zombieHand && besideMe(c, spot) && c.me.idle) {
      yield* c.emote("zombie-hand");
      yield* c.send(c.clicks.take(spot, kind));
      yield* c.waitUntil(() => held() > start || c.me.idle);
    } else {
      yield* c.send(c.clicks.take(spot, kind));
    }
  }
}

// zombie hand can't reach diagonals
function besideMe(c: CollectorApi, { x, y }: Tile): boolean {
  return Math.abs(x - c.me.position.x) + Math.abs(y - c.me.position.y) === 1;
}

// latest second call blue that still makes it in time for the 6s's death
const SHOOT_BY = 37.8;

// when the first call changes if main uses Nuff's
const NUFF_CALL_CHANGE = 31.8;
// emote, pickup click and landing, before the blue's first click
const ZOMBIE_HAND_TICKS = 3;
// blue from the first runners is either ne of trap or on trap food
const BLUE_NORTH_EAST = tile(47, 33);

/**
 * Blue second: zombie hand first call eggs to your west while there's time, in case it isn't blue.
 * If the egg is ne of trap, stand on it a tick before the call change and take it. If it's on trap food, zombie hand it
 * from beside, standing on the food can hold up a runner.
 * Go straight to the cannon from there, def bumps the 6s from (46,38) so it stays north.
 */
function* waitForSecondBlue(c: CollectorApi, firstEgg: EggItem): ScriptSteps {
  const nuff = () => heardChat(c, NUFF_CALL, { role: "healer" });
  const changeAt = () => (nuff() ? NUFF_CALL_CHANGE : FIRST_CALL_CHANGE);
  const onNorthEast = () => groundEggs(c, "blue-egg").some((at) => sameTile(at, BLUE_NORTH_EAST));
  yield* zombieHandWest(c, firstEgg, () => changeAt() - ZOMBIE_HAND_TICKS * TICK);
  // don't call until you've taken the blue
  c.holdCalls();
  const held = () => c.me.bagEggs + c.me.count("blue-egg");
  const start = held();
  // no call right after it changes, so take the blue without waiting to hear it
  const changed = () => c.heard !== firstEgg;
  yield* c.waitUntil(() => changed() || c.time >= changeAt() - TICK - TICK / 2);
  const [beside] = groundEggs(c, "blue-egg").filter((at) => besideMe(c, at));
  if (onNorthEast()) {
    yield* c.startWalking(BLUE_NORTH_EAST);
  } else if (beside !== undefined) {
    yield* zombieHandOnChange(c, beside, changed);
    yield* c.waitUntil(() => held() > start || c.me.idle);
  }
  yield* c.waitUntil(changed);
  const notBlue = () => c.heard !== null && c.heard !== "blue-egg";
  if (held() === start) {
    yield* takeEgg(c, "blue-egg", () => c.time >= SHOOT_BY || notBlue(), false);
  }
  c.keepCalling();
}

// how many first call reds to zombie hand from any side, in case it isn't blue
const FIRST_CALL_EGGS = 2;

// zombie hand eggs to your west, or on any side until you have 2, starting by the given time. never step out
function* zombieHandWest(c: CollectorApi, kind: EggItem, startBy: () => number): ScriptSteps {
  // greens can wait, you'd always take reds if second call is red
  const few = () => kind === "red-egg" && c.me.bagEggs + c.me.count(kind) < FIRST_CALL_EGGS;
  const west = () => groundEggs(c, kind).find((at) => (few() || at.x < c.me.position.x) && besideMe(c, at));
  while (c.time <= startBy() + TICK / 2) {
    const spot = west();
    if (spot === undefined || !c.me.idle) {
      yield* c.wait();
      continue;
    }
    yield* c.emote("zombie-hand");
    yield* c.send(c.clicks.take(spot, kind));
    yield* c.wait();
  }
}

// emote a tick before the call change, pick up once you see it change. lands on the call's second tick, so it's safe on
// any pid
function* zombieHandOnChange(c: CollectorApi, blue: Tile, changed: () => boolean): ScriptSteps {
  for (;;) {
    yield* c.emote("zombie-hand");
    // a late Nuff's holds the call 2 more ticks, so emote again
    yield* c.waitUntil(changed, 1);
    if (changed()) {
      yield* c.send(c.clicks.take(blue, "blue-egg"));
      return;
    }
  }
}

// leave with def once they drop their last food
const LEAD_FROM = 50.4;
// healer is spamming by now, so leave any later lure where it is
const LEAD_UNTIL = 57.0;
// down the east side of the cannon to the horn platform
const TO_PLATFORM = [tile(43, 26), tile(45, 18)];
// main's column, once they're on the platform. followers end up on lure tile (46,22)
const PLATFORM = tile(46, 17);
const ONTO_COLUMN_AT = 58.2;

// render runners from here after the shot. 2e of the launcher tile, so rps north of the cannon are easier for healer to
// reach on the way to the dispenser
const RENDER_TILE = tile(42, 33);

/**
 * Render runners from the cannon. If an rp lures on you, lead it to the platform for the healer, unless 2a called for a
 * render first.
 */
function* renderAndLead(c: CollectorApi): ScriptSteps {
  const luredRp = () => rpOnMe(c)?.id;
  const leads = () => c.time >= LEAD_FROM && luredRp() !== undefined && mayLeaveCannon(c, COLL_RENDER);
  yield* c.walkTo(RENDER_TILE);
  yield* c.waitUntil(() => c.time >= LEAD_UNTIL || leads() || badBlue(c));
  if (badBlue(c)) {
    yield* playBadBlueColl(c);
    return;
  }
  const rp = luredRp();
  if (rp === undefined || c.time >= LEAD_UNTIL) {
    return;
  }
  if (!mainRenders(c)) {
    c.chat(TWO_A_RENDER);
  }
  c.note(`coll led the ${rp * 6}s to the platform`);
  for (const spot of TO_PLATFORM) {
    yield* c.walkTo(spot);
  }
  yield* c.waitUntilTime(ONTO_COLUMN_AT);
  yield* c.walkTo(PLATFORM);
}

const SIX = 1;

/**
 * Shoot the blue once it'd land on or after the 6s's death (go by its health bar), as long as the 6s is nearest to the
 * launcher. Hitting a dying healer with a blue makes a zombie.
 */
function* shootSix(c: CollectorApi, tracker: PoisonTracker): ScriptSteps {
  for (;;) {
    const six = livingHealer(c, SIX);
    if (six === undefined) {
      c.note("the 6s died before the blue");
      return;
    }
    // shot goes off a tick after the click
    const lands = c.game.tick + 1 + eggFlightTicks(chebyshev(six.position, EAST_LAUNCHER));
    tracker.update(c.game.tick, c.game.healers);
    const dies = deathTick(tracker.estimate(six), c.game.tick, (tick) => regenOn(six, tick));
    if (lands >= dies) {
      if (launcherTarget(c, EAST_LAUNCHER)?.id !== SIX) {
        c.note("the 6s isn't nearest the launcher");
      }
      yield* c.send(c.clicks.fire("blue", "healer"));
      c.note(`fired the blue at ${c.time.toFixed(1)}`);
      // can't click anything while the egg is in the air
      yield* c.waitUntil(() => c.me.idle);
      return;
    }
    yield* c.wait();
  }
}
