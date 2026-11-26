import { chebyshev, sameTile, teammateScript, tile, type PlayerApi, type ScriptSteps, type Tile } from "ba-sim";
import {
  badBlue,
  BAD_BLUE_END,
  CAPE_FROM,
  holdTheStand,
  shootDuringCape,
  toTheLauncherStand,
  deathTick,
  eachTick,
  heardEgg,
  hearEgg,
  launcherTarget,
  livingHealer,
  poisonTracker,
  regenOn,
  groundEggs,
  healerOnMe,
  mainRenders,
  mayLeaveCannon,
  RP_ME_NEED_RENDER,
  TWO_A_RENDER,
  type CalledEgg,
  type PoisonTracker,
} from "ba-sim/strats";
import { EAST_HOPPER, EAST_LAUNCHER } from "ba-sim/tiles";

// east of the trap, in sight of the 6s, 18s and 24s spawns to lure them (user)
const LURE_TILE = tile(47, 34);
// south of the trap, out of sight of the 12s and 30s spawns (recording)
const HIDE_TILE = tile(47, 29);
const HIDE_AT = 6.0;
const BACK_AT = 13.2;
// the tile the collector renders the runners from after the shot, 2 east of the launcher's, so rps lured north of the
// cannon are easier to reach on the healer player's way to the dispenser (user)
const RENDER_TILE = tile(42, 33);
// the blue eggs from the first runners' deaths drop by the trap
const EGGS_EAST_OF = 44;
const FIRST_CALL_END = 30.6;
const LEAVE_AT = 28.8;
const SIX = 1;

/**
 * Wave 9 blue. Lures the 6s, 18s and 24s east of the trap and takes a blue egg dropped by a runner's death there, in the
 * first call or the second. Loads it into the east hopper, leaving x=47 at 28.8 at the soonest, and shoots it at the 6s
 * so it lands as the 6s dies, which makes a zombie that dies again with the rest. Then renders the runners from the
 * cannon.
 */
export default teammateScript({
  id: "w9-blue-coll",
  name: "W9 blue coll",
  role: "collector",
  waves: [9],
  *run(c) {
    c.keepCalling();
    // counts the healers' hitsplats, as a player reads when the 6s dies
    const tracker = poisonTracker();
    const chat = eggChat(c);
    yield* eachTick(
      () => {
        tracker.update(c.game.tick, c.game.healers);
        chat.check();
      },
      play(c, tracker, chat),
    );
    // the chat calls outlast the clicks, e.g. the zombie check after the shot
    yield* eachTick(chat.check, c.waitUntil(chat.settled, Infinity));
  },
});

// how long after the blue's shot the zombie shows
const ZOMBIE_WITHIN = 3;

/** The collector's calls in friends chat (user). */
interface EggChat {
  /** Types the first call's egg (e.g. "b1"), and "no b" when neither of the first two calls is blue. */
  readonly check: () => void;
  /** Types "bad" unless a zombie shows within a few ticks, as after the blue's shot. */
  readonly expectZombie: () => void;
  /** Returns whether no call is left to type. */
  readonly settled: () => boolean;
}

function eggChat(c: PlayerApi): EggChat {
  let first: CalledEgg | null = null;
  let changed = false;
  let secondHeard = false;
  let zombieBy: number | null = null;
  // the heard call clears on the call change, which a stall (e.g. the main's Nuff's) holds past 30.6
  const typeCalls = () => {
    const egg = heardEgg(c);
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

function* play(c: PlayerApi, tracker: PoisonTracker, chat: EggChat): ScriptSteps {
  yield* c.send(c.clicks.walk(LURE_TILE));
  yield* c.waitUntilTime(HIDE_AT);
  yield* c.send(c.clicks.walk(HIDE_TILE));
  yield* c.waitUntilTime(BACK_AT);
  yield* c.send(c.clicks.walk(LURE_TILE));
  const firstEgg = yield* hearEgg(c);
  if (firstEgg === "blue-egg") {
    yield* takeEgg(c, "blue-egg", () => c.time >= FIRST_CALL_END, true);
    // out of the 30s's sight, so it doesn't lure onto the collector (user)
    yield* c.send(c.clicks.walk(HIDE_TILE));
    // leaving x=47 for the hopper any sooner drags the healers on the collector into the pocket south-east of the cannon
    // (42,31), where rps are awkward, rather than onto its east wall (43,33) (user)
    yield* c.waitUntilTime(LEAVE_AT);
  } else {
    yield* waitForSecondBlue(c, firstEgg);
  }
  const noBlue = firstEgg !== "blue-egg" && heardEgg(c) !== null && heardEgg(c) !== "blue-egg";
  if (noBlue || badBlue(c)) {
    yield* toTheLauncher(c);
    return;
  }
  if (c.me.bagEggs + c.me.count("blue-egg") === 0) {
    c.note("no blue egg");
    if (firstEgg === "blue-egg" || heardEgg(c) === "blue-egg") {
      chat.expectZombie();
    }
    yield* renderAndLead(c);
    return;
  }
  // the hopper takes the bag's eggs first, so the first call's egg goes out before the blue goes in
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

// the 30s, 36s and 42s, which the healer player rps after the restock
const RPS = [5, 6, 7];
// the collector leaves with the defender, once it drops its last food (recording)
const LEAD_FROM = 50.4;
// a lure later than this stays where it is, as the healer player's spam is on by then
const LEAD_UNTIL = 57.0;
// north up the cannon's east side to the horn of glory platform (recording)
const TO_PLATFORM = [tile(43, 26), tile(45, 18)];
// onto the main's column, once the main stands on the platform, so followers come down onto lure tile (46,22)
const PLATFORM = tile(46, 17);
const ONTO_COLUMN_AT = 58.2;

/**
 * Renders the runners from the cannon. An rp lured onto the collector there gets led to the platform for the healer
 * player's spam, unless the 2nd attacker called first for a render (user).
 */
function* renderAndLead(c: PlayerApi): ScriptSteps {
  const rpOnMe = () => RPS.find((id) => healerOnMe(c, id));
  const leads = () => c.time >= LEAD_FROM && rpOnMe() !== undefined && mayLeaveCannon(c, RP_ME_NEED_RENDER);
  yield* c.walkTo(RENDER_TILE);
  yield* c.waitUntil(() => c.time >= LEAD_UNTIL || leads() || badBlue(c));
  if (badBlue(c)) {
    yield* toTheLauncher(c);
    return;
  }
  const rp = rpOnMe();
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

/**
 * Bad blue (user): loads the first call's eggs, renders from beside the east launcher so healers lured onto the
 * collector gather at the cannon, and fires the eggs at healers during the main's cape.
 */
function* toTheLauncher(c: PlayerApi): ScriptSteps {
  if (c.me.bagEggs > 0) {
    yield* c.send(c.clicks.loadHopper(EAST_HOPPER));
    yield* c.waitUntil(() => c.me.bagEggs === 0);
  }
  yield* toTheLauncherStand(c);
  yield* holdTheStand(c, CAPE_FROM);
  yield* shootDuringCape(c, BAD_BLUE_END);
}

// the latest a blue taken in the second call still reaches the 6s's death
const SHOOT_BY = 37.8;
// the zombie hand's emote a tick before the call change, and its pickup clicked once the collector sees the change, so
// the egg lands on the call's second tick, which no PID order makes too early (user)
function* zombieHandOnChange(c: PlayerApi, blue: Tile, changed: () => boolean): ScriptSteps {
  for (;;) {
    yield* c.send(c.clicks.emote());
    // a late Nuff's holds the change another 2 ticks, so the emote goes again
    yield* c.waitUntil(changed, 1);
    if (changed()) {
      yield* c.send(c.clicks.take(blue, "blue-egg"));
      return;
    }
  }
}

// the call changes then, or then when the main's Nuff's holds it
const CALL_CHANGE = 30.6;
const NUFF_CALL_CHANGE = 31.8;
const TICK = 0.6;
// an emote, the pickup's click and its landing, before the blue's first click
const ZOMBIE_HAND_TICKS = 3;
// the blue from the first runners' deaths lies north-east of the trap, or else on the trap food (recording)
const BLUE_NORTH_EAST = tile(47, 33);

/**
 * Blue second (user): zombie hands each of the first call's eggs that lies west beside the collector while there's
 * time, in case no blue comes. A blue north-east of the trap gets stood on a tick before the call change and taken on
 * it. One on the trap food gets zombie handed from beside it, as standing on the food can hold up a runner coming to
 * eat it, e.g. one waiting by an uncharged trap.
 * Going straight to the cannon from there keeps the 6s lured north, as the defender bumps it from (46,38).
 */
function* waitForSecondBlue(c: PlayerApi, firstEgg: CalledEgg): ScriptSteps {
  const nuff = () => c.chatMessages.some(({ role, text }) => role === "healer" && text.toLowerCase() === "nuff");
  const changeAt = () => (nuff() ? NUFF_CALL_CHANGE : CALL_CHANGE);
  const onNorthEast = () => groundEggs(c, "blue-egg").some((at) => sameTile(at, BLUE_NORTH_EAST));
  yield* zombieHandWest(c, firstEgg, () => changeAt() - ZOMBIE_HAND_TICKS * TICK);
  // the collector calls only after taking the blue, on the way to load it (user)
  c.holdCalls();
  const held = () => c.me.bagEggs + c.me.count("blue-egg");
  const start = held();
  // the heard call clears on the change, and the collector takes the blue then without waiting to hear it (user)
  const changed = () => heardEgg(c) !== firstEgg;
  yield* c.waitUntil(() => changed() || c.time >= changeAt() - TICK - TICK / 2);
  const [beside] = groundEggs(c, "blue-egg").filter((at) => besideMe(c, at));
  if (onNorthEast()) {
    yield* c.send(c.clicks.walk(BLUE_NORTH_EAST));
  } else if (beside !== undefined) {
    yield* zombieHandOnChange(c, beside, changed);
    yield* c.waitUntil(() => held() > start || c.me.idle);
  }
  yield* c.waitUntil(changed);
  const notBlue = () => heardEgg(c) !== null && heardEgg(c) !== "blue-egg";
  if (held() === start) {
    yield* takeEgg(c, "blue-egg", () => c.time >= SHOOT_BY || notBlue(), false);
  }
  c.keepCalling();
}

// zombie hands each egg of the kind that lies west beside the collector, starting by the time, and never steps out
function* zombieHandWest(c: PlayerApi, kind: CalledEgg, startBy: () => number): ScriptSteps {
  const west = () => groundEggs(c, kind).find((at) => at.x < c.me.position.x && besideMe(c, at));
  while (c.time <= startBy() + TICK / 2) {
    const spot = west();
    if (spot === undefined || !c.me.idle) {
      yield* c.wait();
      continue;
    }
    yield* c.send(c.clicks.emote());
    yield* c.send(c.clicks.take(spot, kind));
    yield* c.wait();
  }
}

// the zombie hand reaches an egg straight beside the player, not a diagonal one (user)
function besideMe(c: PlayerApi, { x, y }: Tile): boolean {
  return Math.abs(x - c.me.position.x) + Math.abs(y - c.me.position.y) === 1;
}

/**
 * Takes the nearest egg of the kind by the trap. With the zombie hand, one beside the collector is taken with the emote,
 * which picks it up without stepping off the tile, so the healers it lured stay stuck on the wall north (user).
 */
function* takeEgg(c: PlayerApi, kind: CalledEgg, done: () => boolean, zombieHand: boolean): ScriptSteps {
  const held = () => c.me.bagEggs + c.me.count(kind);
  const start = held();
  while (held() === start && !done()) {
    const [spot] = groundEggs(c, kind)
      .filter(({ x }) => x >= EGGS_EAST_OF)
      .sort((a, b) => chebyshev(a, c.me.position) - chebyshev(b, c.me.position));
    if (spot === undefined) {
      yield* c.wait();
    } else if (zombieHand && besideMe(c, spot) && c.me.idle) {
      yield* c.send(c.clicks.emote());
      yield* c.send(c.clicks.take(spot, kind));
      yield* c.waitUntil(() => held() > start || c.me.idle);
    } else {
      yield* c.send(c.clicks.take(spot, kind));
    }
  }
}

// an egg's flight in ticks over the distance (the client's cycles over 30 per tick)
function flightTicks(distance: number): number {
  return Math.floor((100 + 5 * distance) / 30) + 1;
}

/**
 * Fires the blue once it lands on or after the 6s's death from poison, read from its health bar, while the 6s is the
 * healer nearest the launcher. A blue on a dying healer makes a zombie.
 */
function* shootSix(c: PlayerApi, tracker: PoisonTracker): ScriptSteps {
  for (;;) {
    const six = livingHealer(c, SIX);
    if (six === undefined) {
      c.note("the 6s died before the blue");
      return;
    }
    // a click fires on the next tick
    const lands = c.game.tick + 1 + flightTicks(chebyshev(six.position, EAST_LAUNCHER));
    tracker.update(c.game.tick, c.game.healers);
    const dies = deathTick(tracker.estimate(six), c.game.tick, (tick) => regenOn(six, tick));
    if (lands >= dies) {
      if (launcherTarget(c, EAST_LAUNCHER)?.id !== SIX) {
        c.note("the 6s isn't nearest the launcher");
      }
      yield* c.send(c.clicks.fire("blue", "healer"));
      c.note(`fired the blue at ${c.time.toFixed(1)}`);
      // the shot stalls the collector for the egg's flight, which drops clicks
      yield* c.waitUntil(() => c.me.idle);
      return;
    }
    yield* c.wait();
  }
}
