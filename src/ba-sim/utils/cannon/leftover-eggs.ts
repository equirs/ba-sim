import type { CollectorApi, EggItem, PlayerApi, ScriptSteps, Tile } from "../../core/api";
import { chebyshev, sameTile } from "../../core/tile";
import { AT_CONVERTER, EAST_HOPPER, EAST_LAUNCHER, WEST_HOPPER, WEST_LAUNCHER } from "../../tiles";
import { convertToRed, eggsHeld, groundEggs, loadReds } from "./collecting";
import { wouldBlockRunner } from "../movement/moving";
import { eggsToTry } from "../calls/unheard-calls";
import { callReds } from "./red-calls";
import { leftoverStall } from "../wave-end/leftover-stall";
import {
  healersOrRunnersLeft,
  leftoverAim,
  leftoverHitpoints,
  leftoversOutlive,
  WORTH_EGGS_TICKS,
} from "./leftover-penance";
import { RED_DAMAGE, HOPPER_CAP } from "../../mechanics";

/**
 * The cannon a team shoots leftover penance from.
 *
 * @category Leftover penance
 */
export interface LeftoverCannon {
  readonly launcher: Tile;
  readonly hopper: Tile;
}

/** @category Leftover penance */
export const EAST_SIDE_CANNON: LeftoverCannon = { launcher: EAST_LAUNCHER, hopper: EAST_HOPPER };
/** @category Leftover penance */
export const WEST_SIDE_CANNON: LeftoverCannon = { launcher: WEST_LAUNCHER, hopper: WEST_HOPPER };

// a single red can't kill a leftover, so fewer eggs aren't worth the trip
const FEWEST_EGGS = 2;
// roughly how long it takes to pick up another egg that isn't near the rest
const EGG_APART_TICKS = 5;
const SEARCH_RADIUS = 14;
// roughly how long an egg on the ground takes to become a landed shot, for reds and for eggs that need converting
const RED_TRIP_TICKS = 15;
const CONVERTED_TRIP_TICKS = 32;

/**
 * Shoots the loaded reds at leftover healers and runners until none are left. Any teammate can use this once their own
 * job is done at the end of a wave.
 *
 * @category Leftover penance
 */
export function* shootLeftovers(p: PlayerApi, { launcher }: LeftoverCannon): ScriptSteps {
  const shots = new LeftoverShots(launcher);
  while (healersOrRunnersLeft(p)) {
    yield* shots.step(p);
  }
}

// how long shooters wait for the main's stall, which starts a tick after the main sees the reds
const STALL_WAIT_TICKS = 3;

// shoots at the leftovers, waiting briefly for the main's stall when the loaded reds aren't enough without one
class LeftoverShots {
  #loadedOn: number | null = null;

  constructor(private readonly launcher: Tile) {}

  *step(p: PlayerApi): ScriptSteps {
    const loaded = p.game.eggsLoaded("red") > 0;
    this.#loadedOn = loaded ? (this.#loadedOn ?? p.game.tick) : null;
    const aim = loaded && !this.#holds(p) ? leftoverAim(p, this.launcher) : null;
    if (aim !== null) {
      yield* p.shoot(this.launcher, "red", aim);
    } else {
      // opening the launcher early lets the shot go off on the stall's first tick
      const opens = loaded && !p.me.launcherOpen && p.me.idle;
      yield* opens ? p.send(p.clicks.openLauncher(this.launcher)) : p.wait();
    }
  }

  // whether a worthwhile stall should start soon, with none running
  #holds(p: PlayerApi): boolean {
    const stalled = (p.game.stallEndsOn ?? 0) > p.game.tick;
    const waited = p.game.tick - (this.#loadedOn ?? p.game.tick);
    return !stalled && waited < STALL_WAIT_TICKS && leftoverStall(p, this.launcher) !== null;
  }
}

/**
 * Plays the collector's part of the leftover cleanup. With no reds loaded and penance that would survive, takes at
 * least 2 eggs of the current call and converts them unless they're red. Then calls the number of reds, loads them and
 * shoots.
 *
 * @category Leftover penance
 */
export function* fetchEggsForLeftovers(c: CollectorApi, cannon: LeftoverCannon): ScriptSteps {
  const shots = new LeftoverShots(cannon.launcher);
  while (healersOrRunnersLeft(c)) {
    if (c.game.eggsLoaded("red") > 0) {
      yield* shots.step(c);
    } else if (eggsHeld(c) > 0 && leftoversOutlive(c, WORTH_EGGS_TICKS)) {
      yield* loadHeld(c, cannon.hopper);
    } else {
      const color = eggsToTry(c).find((egg) => tripPays(c, egg));
      yield* color === undefined ? c.wait() : takeLeftoverEggs(c, color, cannon.hopper);
    }
  }
}

function tripPays(c: CollectorApi, color: EggItem): boolean {
  const ticks = color === "red-egg" ? RED_TRIP_TICKS : CONVERTED_TRIP_TICKS;
  return leftoversOutlive(c, ticks) && eggsInReach(c, color) >= FEWEST_EGGS;
}

function eggsInReach(c: CollectorApi, color: EggItem): number {
  return groundEggs(c, color, SEARCH_RADIUS).reduce((sum, at) => sum + eggsAt(c, at, color), 0);
}

function eggsAt(c: CollectorApi, spot: Tile, color: EggItem): number {
  return c.game.groundAt(spot).filter(({ kind }) => kind === color).length;
}

// The best tile to take the next egg from, out of the runners' way. It favors piles, e.g. from a multikill, and tiles
// on the way to `next`. It compares walk times, since the cannon platform makes some nearby eggs a long walk.
function bestEggTile(
  c: CollectorApi,
  color: EggItem,
  { wanted, next }: { wanted: number; next: Tile },
): Tile | undefined {
  const eggsOn = (spot: Tile) => eggsAt(c, spot, color);
  const spots = groundEggs(c, color, SEARCH_RADIUS);
  const ticks = (spot: Tile) => {
    const landings = c.previewLandings(c.clicks.walk(spot));
    const reached = sameTile(landings.at(-1) ?? c.me.position, spot);
    const pile = spots.filter((at) => chebyshev(at, spot) <= 1).reduce((sum, at) => sum + eggsOn(at), 0);
    const onward = chebyshev(spot, next) / 2;
    return reached ? landings.length + onward + EGG_APART_TICKS * Math.max(0, wanted - pile) : Infinity;
  };
  return spots
    .filter((spot) => !wouldBlockRunner(c, [c.clicks.walk(spot)]))
    .map((spot) => ({ spot, takes: ticks(spot) }))
    .filter(({ takes }) => takes < Infinity)
    .sort((a, b) => a.takes - b.takes)[0]?.spot;
}

// takes the eggs the leftovers need, stopping early once the call changes or a guessed color explodes
function* takeLeftoverEggs(c: CollectorApi, color: EggItem, hopper: Tile): ScriptSteps {
  const called = () => eggsToTry(c).includes(color);
  c.note("took eggs for leftover penance");
  for (let left = eggsNeeded(c, color); left > 0 && called(); left = eggsNeeded(c, color) - c.me.bagEggs) {
    const spot = bestEggTile(c, color, { wanted: left, next: color === "red-egg" ? hopper : AT_CONVERTER });
    if (spot === undefined) {
      break;
    }
    const bagged = c.me.bagEggs;
    yield* c.send(c.clicks.take(spot, color));
    yield* c.waitUntil(() => c.me.bagEggs > bagged || c.me.idle || !called());
  }
  yield* c.send(c.clicks.emptyBag());
  yield* c.waitUntil(() => c.me.bagEggs === 0);
}

// enough reds for the leftovers' hitpoints, plus a spare in case one breaks while converting
function eggsNeeded(c: CollectorApi, color: EggItem): number {
  const reds = Math.ceil(leftoverHitpoints(c) / RED_DAMAGE);
  return Math.min(HOPPER_CAP, Math.max(FEWEST_EGGS, reds) + (color === "red-egg" ? 0 : 1));
}

// takes one step at a time, to react to a call change or the last death in between
function* loadHeld(c: CollectorApi, hopper: Tile): ScriptSteps {
  if (c.me.count("green-egg") + c.me.count("blue-egg") > 0) {
    yield* c.walkTo(AT_CONVERTER);
    yield* convertToRed(c);
  }
  if (c.me.count("red-egg") > 0) {
    callReds(c);
    yield* loadReds(c, hopper);
  }
}
