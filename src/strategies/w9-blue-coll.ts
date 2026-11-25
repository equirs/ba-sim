import { chebyshev, teammateScript, tile, type PlayerApi, type ScriptSteps } from "ba-sim";
import {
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
    yield* takeBlue(c, () => c.time >= FIRST_CALL_END, true);
    // out of the 30s's sight, so it doesn't lure onto the collector (user)
    yield* c.send(c.clicks.walk(HIDE_TILE));
    // leaving x=47 for the hopper any sooner drags the healers on the collector into the pocket south-east of the cannon
    // (42,31), where rps are awkward, rather than onto its east wall (43,33) (user)
    yield* c.waitUntilTime(LEAVE_AT);
  } else {
    yield* c.waitUntil(() => heardEgg(c) !== null && heardEgg(c) !== firstEgg);
    if (heardEgg(c) === "blue-egg") {
      // the blue goes in as soon as it can, so the collector takes it straight away (user)
      yield* takeBlue(c, () => c.time >= SHOOT_BY, false);
    }
  }
  if (c.me.bagEggs + c.me.count("blue-egg") === 0) {
    c.note("no blue egg");
    if (firstEgg === "blue-egg" || heardEgg(c) === "blue-egg") {
      chat.expectZombie();
    }
    yield* renderAndLead(c);
    return;
  }
  // the hopper takes the bag's eggs first, so the blue needs no emptying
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
  yield* c.waitUntil(() => c.time >= LEAD_UNTIL || leads());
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

// the latest a blue taken in the second call still reaches the 6s's death
const SHOOT_BY = 37.8;

/**
 * Takes the nearest blue egg by the trap. With the zombie hand, one beside the collector is taken with the emote, which picks it
 * up without stepping off the tile, so the healers it lured stay stuck on the wall north (user).
 */
function* takeBlue(c: PlayerApi, done: () => boolean, zombieHand: boolean): ScriptSteps {
  const held = () => c.me.bagEggs + c.me.count("blue-egg");
  const start = held();
  while (held() === start && !done()) {
    const [spot] = groundEggs(c, "blue-egg")
      .filter(({ x }) => x >= EGGS_EAST_OF)
      .sort((a, b) => chebyshev(a, c.me.position) - chebyshev(b, c.me.position));
    if (spot === undefined) {
      yield* c.wait();
    } else if (zombieHand && chebyshev(spot, c.me.position) === 1 && c.me.idle) {
      yield* c.send(c.clicks.emote());
      yield* c.send(c.clicks.take(spot, "blue-egg"));
      yield* c.waitUntil(() => held() > start || c.me.idle);
    } else {
      yield* c.send(c.clicks.take(spot, "blue-egg"));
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
