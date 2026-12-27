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

// one red alone kills no leftover, so fewer eggs aren't worth the trip
const FEWEST_EGGS = 2;
// about how long another egg takes to get when it lies apart from the rest
const EGG_APART_TICKS = 5;
const SEARCH_RADIUS = 14;
// about how long eggs take from the floor to a shot landing, for reds and by the converter
const RED_TRIP_TICKS = 15;
const CONVERTED_TRIP_TICKS = 32;

/**
 * Shoots the reds loaded at leftover healers and runners until none are left. For any teammate done with its own job at
 * the end of a wave.
 *
 * @category Leftover penance
 */
export function* shootLeftovers(p: PlayerApi, { launcher }: LeftoverCannon): ScriptSteps {
  const shots = new LeftoverShots(launcher);
  while (healersOrRunnersLeft(p)) {
    yield* shots.step(p);
  }
}

// how long the shooters wait for the main's stall, which starts a tick after it sees the reds
const STALL_WAIT_TICKS = 3;

// the shots at the leftovers, which wait a little for the main's stall when the reds loaded aren't enough without it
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
      // with the launcher open, the shot goes off on the stall's first tick
      const opens = loaded && !p.me.launcherOpen && p.me.idle;
      yield* opens ? p.send(p.clicks.openLauncher(this.launcher)) : p.wait();
    }
  }

  // whether a stall that pays off should start soon, with none running
  #holds(p: PlayerApi): boolean {
    const stalled = (p.game.stallEndsOn ?? 0) > p.game.tick;
    const waited = p.game.tick - (this.#loadedOn ?? p.game.tick);
    return !stalled && waited < STALL_WAIT_TICKS && leftoverStall(p, this.launcher) !== null;
  }
}

/**
 * Plays the collector's part of the cleanup. With no reds loaded and penance that would live on, takes at least 2 of
 * the call's eggs and converts them unless they're red. Then calls the number, loads them and shoots.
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

// The tile to take an egg from next, out of the runners' way: the one that gets the most eggs soonest, e.g. the pile a
// multikill leaves, on the way to the next tile. Walks are timed, since the cannon's platform makes some near eggs a long way round.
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

// takes the eggs the leftovers need, or fewer once the call changes or a guessed color explodes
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

// enough reds for the leftovers' hitpoints, with a spare for one that breaks converting
function eggsNeeded(c: CollectorApi, color: EggItem): number {
  const reds = Math.ceil(leftoverHitpoints(c) / RED_DAMAGE);
  return Math.min(HOPPER_CAP, Math.max(FEWEST_EGGS, reds) + (color === "red-egg" ? 0 : 1));
}

// one step at a time, so a call change or the last death shows in between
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
