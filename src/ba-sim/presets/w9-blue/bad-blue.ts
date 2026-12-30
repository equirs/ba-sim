import { lastHealerOut } from "../../utils/penance/spawn-timing";
import type { EggColor, HealerView, PlayerApi, ScriptSteps, Tile } from "../../core/api";
import { sameTile, tile } from "../../core/tile";
import { EAST_CANNON, EAST_LAUNCHER } from "../../tiles";
import { launcherTarget } from "../../utils/cannon/launcher-target";
import { redAim, shootAt } from "../../utils/cannon/wandering-runner";
import { stepOffRunnerPaths } from "../../utils/movement/moving";
import { keepOffDefender, keepOffDefendersTile } from "../../utils/movement/phasing";
import { heardChat } from "../../utils/calls/chat-calls";
import { followsMe } from "../../utils/penance/healer-targets";

// W9 bad blue: neither of the first two egg calls is blue, or there's no zombie. The 8th healer will spawn, so bring
// healers to the east cannon instead of the horn. Kill the 12s before 66.0, wave ends around 84.0.

/** Coll calls this if neither of the first two egg calls is blue. */
export const NO_BLUE = "no b";
/** Coll calls this if there's no zombie. */
export const BAD_BLUE = "bad";

/** Returns whether coll called a bad blue. Friends chat capitalizes the first letter. */
export function badBlue(p: PlayerApi): boolean {
  return heardChat(p, NO_BLUE, { role: "collector" }) || heardChat(p, BAD_BLUE, { role: "collector" });
}

// healers on you at the launcher stop north of the cannon, from this row up. they'd be closer to the launcher than the
// 8th
const NORTH_OF_CANNON = 35;
// pull healers down the east side to here before going into the crevice
const EAST_PULL = tile(43, 28);
// how long to wait there for them to come down
const PULL_WAIT = 8;

/**
 * Go to the launcher stand. If you have healers north of the cannon, pull them down the east side first so they end up
 * in the pocket (42,31) or on the east side (43,33). Leaves the north side for the 8th.
 */
export function* toTheLauncherStand(p: PlayerApi): ScriptSteps {
  const inTheWay = () => p.game.healers.some((healer) => inTheEighthsWay(p, healer));
  if (inTheWay()) {
    p.note("pulls healers east");
    yield* walkGuarded(p, EAST_PULL);
    const until = p.game.tick + PULL_WAIT;
    // leave as they reach the ne corner of the cannon, a tick early, so they stop at (43,33) instead of following you
    // into the pocket
    const coming = () =>
      p.game.healers.some((healer) => inTheEighthsWay(p, healer) && healer.position.y > NORTH_OF_CANNON);
    yield* p.waitUntil(() => !coming() || p.game.tick >= until);
  }
  yield* walkGuarded(p, EAST_CANNON);
}

function inTheEighthsWay(p: PlayerApi, healer: HealerView): boolean {
  const eighth = healer.id === p.game.healersTotal;
  return !healer.zombie && !eighth && followsMe(p, healer) && northOfCannon(healer);
}

// longest a guarded walk can take
const WALK_LIMIT = 60;

/** Coll walks around runners and the def, bumping or phasing them loses runners. Everyone else walks straight there. */
export function* walkGuarded(p: PlayerApi, to: Tile): ScriptSteps {
  const defender = p.game.players("defender").some(({ slot }) => slot === p.me.slot);
  if (!p.game.players("collector").some(({ slot }) => slot === p.me.slot)) {
    yield* p.walkTo(to);
    return;
  }
  const arrived = () => sameTile(p.me.position, to) && p.me.destination === null;
  for (let tick = 0; tick < WALK_LIMIT && !arrived(); tick++) {
    const walk = defender ? p.clicks.walk(to) : keepOffDefendersTile(p, keepOffDefender(p, p.clicks.walk(to)));
    yield* stepOffRunnerPaths(p, walk.type === "walk" ? walk.target : to, { plan: true });
  }
}

/** Returns whether one of your healers is north of the cannon, where it'd eat the 8th's reds. */
export function pullNeeded(p: PlayerApi): boolean {
  return p.game.healers.some((healer) => inTheEighthsWay(p, healer));
}

/**
 * Hold the launcher stand until this time or main's cape. If a healer comes at you north of the cannon, pull it east
 * again.
 */
export function* holdTheStand(p: PlayerApi, until: number): ScriptSteps {
  const over = () => p.time >= until || capeStarted(p);
  for (;;) {
    yield* p.waitUntil(() => over() || pullNeeded(p), Infinity);
    if (over()) {
      return;
    }
    yield* toTheLauncherStand(p);
  }
}

// main waits for the 8th to cape, so any stall after that is the cape
function capeStarted(p: PlayerApi): boolean {
  return lastHealerOut(p) && stalled(p);
}

// clicking now shoots during main's stall, which doesn't use up eggs
function stalled(p: PlayerApi): boolean {
  return (p.game.stallEndsOn ?? 0) > p.game.tick + 1;
}

/** Main capes once the 8th spawns, at 66.0 or a check earlier. Shoot reds during the stall. */
export const CAPE_FROM = 66.6;
/** Stop holding the stand here to open the launcher before the cape. */
export const OPEN_LAUNCHER_AT = CAPE_FROM - 1.2;

/** Returns whether main is on one of these tiles, or walking to one. */
export function mainOn(p: PlayerApi, tiles: readonly { x: number; y: number }[]): boolean {
  const main = p.game.players("attacker").find(({ name }) => name === "main attacker");
  const on = (at: { x: number; y: number } | null) => at !== null && tiles.some((each) => sameTile(each, at));
  return main !== undefined && (on(main.position) || on(main.destination));
}

const DAMAGING_EGGS: readonly EggColor[] = ["red", "green"];

/**
 * Open the launcher and keep it open, shoot from the first tick of main's next stall once the 8th is out. Reds hit the
 * nearest healer, which should be the 8th if everyone else is off the north side. A last runner that wanders comes first.
 * Don't shoot after the stall while main is forcing, it breaks their interface.
 */
export function* shootDuringCape(p: PlayerApi): ScriptSteps {
  const loaded = () => DAMAGING_EGGS.find((color) => p.game.eggsLoaded(color) > 0);
  while (!capeStarted(p) && healersLeft(p)) {
    yield* !p.me.launcherOpen && p.me.idle ? p.send(p.clicks.openLauncher(EAST_LAUNCHER)) : p.wait();
  }
  for (;;) {
    const color = loaded();
    const aim = redAim(p, EAST_LAUNCHER);
    if (color === undefined || aim === null || !stalled(p)) {
      return;
    }
    const outOfRange = aim === "healer" && launcherTarget(p, EAST_LAUNCHER) === undefined;
    // shots are free during the stall, so shoot even if the target is about to die
    yield* outOfRange ? p.wait() : shootAt(p, EAST_LAUNCHER, color, aim);
  }
}

function healersLeft(p: PlayerApi): boolean {
  return p.game.healers.some(({ dying }) => !dying);
}

/** Shoot during each of main's stalls until healers die, e.g. a herblore cape after a reload. */
export function* shootDuringCapes(p: PlayerApi): ScriptSteps {
  while (healersLeft(p)) {
    yield* shootDuringCape(p);
    yield* p.waitUntil(() => !stalled(p) || !healersLeft(p), Infinity);
  }
}

// After cooking cape, the wave is really bad if any healer still has this much hp (separate limit for the 8th). Catches
// most waves that end past 94.0, and few that end by 93.0.
const BAD_HEALER_HP = 15;
const BAD_EIGHTH_HP = 70;

/**
 * Returns whether the wave is about to end after main's cape, so no reload or second cape needed. Counts on healer
 * spamming the rest, which you can't tell from poison alone.
 */
export function endsSoon(p: PlayerApi): boolean {
  const eighth = p.game.healersTotal;
  const bad = ({ id, hitpoints }: HealerView) => hitpoints >= (id === eighth ? BAD_EIGHTH_HP : BAD_HEALER_HP);
  return !p.game.healers.some((healer) => !healer.dying && !healer.zombie && bad(healer));
}

/** Returns whether a living healer is north of the cannon, e.g. on someone south of it. */
export function northOfCannon(healer: HealerView): boolean {
  return !healer.dying && healer.position.y >= NORTH_OF_CANNON;
}
