import type { EggColor, HealerView, PlayerApi, ScriptSteps, Tile } from "../core/api";
import { sameTile, tile } from "../core/tile";
import { EAST_LAUNCHER } from "../tiles";
import { healersOut } from "./wave-end";
import { launcherTarget } from "./cannon-cues";
import { followsMe } from "./natural-ends";
import { stepOffRunnerPaths } from "./moving";
import { keepOffDefender, keepOffDefendersTile } from "./phasing";

// W9 bad blue: neither of the first two egg calls is blue, or the blue makes no zombie. The 8th healer spawns, so the
// team brings healers to the east cannon instead of the horn, the 12s dies before the 66.0 spawn check, and the wave
// ends around 84.0 (user).

/** The collector's call when neither of the first two egg calls is blue. */
export const NO_BLUE = "no b";
/** The collector's call when the blue makes no zombie. */
export const BAD_BLUE = "bad";

/** Returns whether the collector called a bad blue wave in friends chat, which capitalizes the first letter. */
export function badBlue(p: PlayerApi): boolean {
  const called = (text: string) => [NO_BLUE, BAD_BLUE].includes(text.toLowerCase());
  return p.chatMessages.some(({ role, text }) => role === "collector" && called(text));
}

/** Where the collector, defender and 2nd attacker stand by the east launcher, with healers lured onto them (user). */
export const LAUNCHER_STAND = tile(40, 33);

// a healer lured onto a player on the stand stops north of the cannon, from this row on, nearer the launcher than the 8th
const NORTH_OF_CANNON = 35;
// down the east side, where the player leads its healers before walking into the crevice (recordings)
const EAST_PULL = tile(43, 28);
// the most ticks the player waits there for its healers to come down
const PULL_WAIT = 8;

// whether the healer lured onto the player would stop north of the cannon, where the reds meant for the 8th hit it
function inTheEighthsWay(p: PlayerApi, healer: HealerView): boolean {
  const eighth = healer.id === p.game.healersTotal;
  return !healer.zombie && !eighth && followsMe(p, healer) && northOfCannon(healer);
}

/**
 * Walks to the launcher stand. With healers lured onto the player north of the cannon, it first leads them down the
 * east side, so they stop in the pocket (42,31) or on the east side (43,33) and leave the north side to the 8th (user).
 */
export function* toTheLauncherStand(p: PlayerApi): ScriptSteps {
  const inTheWay = () => p.game.healers.some((healer) => inTheEighthsWay(p, healer));
  if (inTheWay()) {
    p.note("pulls healers east");
    yield* walkGuarded(p, EAST_PULL);
    const until = p.game.tick + PULL_WAIT;
    // the player leaves as they come down to the cannon's north-east corner, a tick ahead of reacting, so they stop
    // on the east side (43,33) rather than follow into the pocket (user)
    const coming = () =>
      p.game.healers.some((healer) => inTheEighthsWay(p, healer) && healer.position.y > NORTH_OF_CANNON);
    yield* p.waitUntil(() => !coming() || p.game.tick >= until);
  }
  yield* walkGuarded(p, LAUNCHER_STAND);
}

// the most ticks a guarded walk takes
const WALK_LIMIT = 60;

/**
 * Walks to the tile around the runners' ways, and for a teammate also around the defender's tile, e.g. on the run back
 * from the trap spot to the launcher, since a bumped runner or a phased defender loses runners (user).
 */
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

/** Returns whether a healer lured onto the player stops north of the cannon, where the reds meant for the 8th hit it. */
export function pullNeeded(p: PlayerApi): boolean {
  return p.game.healers.some((healer) => inTheEighthsWay(p, healer));
}

/**
 * Holds the launcher stand until the time or the main's cape, pulling healers that come onto the player north of the
 * cannon east again.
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

/** The main capes once the 8th healer spawns, at 66.0 or a check sooner, and the reds fire during its stall. */
export const CAPE_FROM = 66.6;
/** The shooters stop holding the stand then, to open the launcher's menu ahead of the cape. */
export const OPEN_LAUNCHER_AT = CAPE_FROM - 1.2;
/** The end the reds aim for, 84.0 (tick 140). */
export const BAD_BLUE_END = 140;

/** Returns whether every healer of the wave has spawned, the 8th too. */
export function lastHealerOut(p: PlayerApi): boolean {
  return healersOut(p) >= p.game.healersTotal;
}

/** Returns whether the main attacker stands on, or walks to, one of the tiles. */
export function mainOn(p: PlayerApi, tiles: readonly { x: number; y: number }[]): boolean {
  const main = p.game.players("attacker").find(({ name }) => name === "main attacker");
  const on = (at: { x: number; y: number } | null) => at !== null && tiles.some((each) => sameTile(each, at));
  return main !== undefined && (on(main.position) || on(main.destination));
}

const DAMAGING_EGGS: readonly EggColor[] = ["red", "green"];

// a click sent now lands during the main's stall, which holds the egg count, so shots then cost no eggs
function stalled(p: PlayerApi): boolean {
  return (p.game.stallEndsOn ?? 0) > p.game.tick + 1;
}

// whether the main's cape, which waits for the 8th healer, has started its stall
function capeStarted(p: PlayerApi): boolean {
  return lastHealerOut(p) && stalled(p);
}

function healersLeft(p: PlayerApi): boolean {
  return p.game.healers.some(({ dying }) => !dying);
}

/**
 * Opens the launcher's menu and keeps it open, then fires the loaded eggs from the first tick of the main's next stall
 * from the cape on, once the 8th is out (user). Each goes at the healer nearest the east launcher: with the other
 * healers pulled off the cannon's north side, that's the 8th once it comes (user). A shot during the forcing after the stall would break the interface holding the wave end check.
 */
export function* shootDuringCape(p: PlayerApi): ScriptSteps {
  const loaded = () => DAMAGING_EGGS.find((color) => p.game.eggsLoaded(color) > 0);
  while (!capeStarted(p) && healersLeft(p)) {
    yield* !p.me.launcherOpen && p.me.idle ? p.send(p.clicks.openLauncher(EAST_LAUNCHER)) : p.wait();
  }
  for (;;) {
    const color = loaded();
    if (color === undefined || !healersLeft(p) || !stalled(p)) {
      return;
    }
    // the stall holds the count, so every shot is free, even at a healer dying soon anyway
    yield* launcherTarget(p, EAST_LAUNCHER) === undefined ? p.wait() : p.shoot(EAST_LAUNCHER, color, "healer");
  }
}

/** Fires during each of the main's stalls from the cape on, e.g. a herblore cape after a reload, until the healers die. */
export function* shootDuringCapes(p: PlayerApi): ScriptSteps {
  while (healersLeft(p)) {
    yield* shootDuringCape(p);
    yield* p.waitUntil(() => !stalled(p) || !healersLeft(p), Infinity);
  }
}

// A wave looks really bad after the cooking cape with a healer but the 8th still on this much HP, or the 8th on this
// much. Fit to 40 sims: it flags 14 of the 17 waves that end past 94.0, and 3 that end by 93.0.
const BAD_HEALER_HP = 15;
const BAD_EIGHTH_HP = 70;

/**
 * Returns whether the wave looks about to end after the main's cape, rather than really bad, so it needs no reload and
 * no second cape (user). The healer player's spam kills the rest soon, which their poison alone doesn't show.
 */
export function endsSoon(p: PlayerApi): boolean {
  const eighth = p.game.healersTotal;
  const bad = ({ id, hitpoints }: HealerView) => hitpoints >= (id === eighth ? BAD_EIGHTH_HP : BAD_HEALER_HP);
  return !p.game.healers.some((healer) => !healer.dying && !healer.zombie && bad(healer));
}

/** Returns whether the living healer stops north of the cannon, e.g. lured onto a player south of it. */
export function northOfCannon(healer: HealerView): boolean {
  return !healer.dying && healer.position.y >= NORTH_OF_CANNON;
}
