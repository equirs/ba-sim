import type { Game } from "../game";
import { damageBy, POISON } from "../hits";
import type { Player } from "../player";
import { chebyshev, type Tile } from "../tile";
import { pickEggTarget, splashOrder, type EggAim, type EggTarget } from "./egg-targets";

export const EGG_COLORS = ["red", "green"] as const;
/** The eggs the launchers fire so far. */
export type EggColor = (typeof EGG_COLORS)[number];
/** The eggs a hopper takes, which include blue though it can't be fired yet. */
export type LoadedEgg = EggColor | "blue";

const EGG_NAMES: readonly LoadedEgg[] = ["red", "green", "blue"];
/** The eggs of one color both launchers share at most. */
export const MAX_LOADED_EGGS = 5;
/** Ticks from a shot until its egg leaves the count, unless the scroller is stalled then. */
const DEPLETION_TICKS = 4;
const RED_DAMAGE = 3;
const GREEN_DAMAGE = 1;
const SPLASH_DAMAGE = 1;
const SPLASH_RADIUS = 3;
const SPLASH_ODDS = 2;
const GREEN_POISON_HITS = 4;
const GREEN_POISON_INTERVAL = { runner: 5, healer: 30 } as const;

/**
 * Returns the ticks an egg flies, which end when a green egg hits. These are the projectile's 100 + 5 * distance client
 * cycles, at 30 a tick, rounded up.
 */
export function flightTicks(distance: number): number {
  if (distance <= 4) {
    return 4;
  }
  return distance <= 10 ? 5 : 6;
}

/** An egg on its way, which follows its target wherever it goes. */
export interface EggFlight {
  readonly color: EggColor;
  readonly by: Player;
  readonly from: Tile;
  readonly target: EggTarget;
  readonly firedOn: number;
  readonly landsOn: number;
  /** The distance at the shot, which sets how long the client draws the egg. */
  readonly distance: number;
}

interface GreenPoison {
  readonly interval: number;
  nextOn: number;
  hitsLeft: number;
}

/** The launchers' shared eggs, the eggs in flight, and the poison from green eggs. */
export class Cannon {
  flights: EggFlight[] = [];
  /** Every egg fired this wave, landed or not, for the eggs and hits the client draws. */
  readonly shots: EggFlight[] = [];
  private readonly loaded: Record<LoadedEgg, number> = { red: 0, green: 0, blue: 0 };
  private readonly notReady: Record<LoadedEgg, number> = { red: 0, green: 0, blue: 0 };
  private readonly heldLoads: Record<LoadedEgg, number> = { red: 0, green: 0, blue: 0 };
  private depletions: { readonly color: EggColor; readonly dueOn: number }[] = [];
  private readonly poison = new Map<EggTarget, GreenPoison>();

  count(color: LoadedEgg): number {
    return this.loaded[color];
  }

  /**
   * Adds eggs up to the limit, and returns how many fit. Eggs loaded during a stall stay out of the count until it ends.
   */
  load(color: LoadedEgg, eggs: number, stalled = false): number {
    const fitting = Math.min(eggs, MAX_LOADED_EGGS - this.loaded[color] - this.heldLoads[color]);
    if (stalled) {
      this.heldLoads[color] += fitting;
    } else {
      this.loaded[color] += fitting;
      this.notReady[color] += fitting;
    }
    return fitting;
  }

  /** Returns the loaded eggs that can be fired. */
  ready(color: LoadedEgg): number {
    return Math.max(0, this.loaded[color] - this.notReady[color]);
  }

  /**
   * Fires an egg from a launcher, if the count allows and it has a target, and returns the ticks the shooter is stalled,
   * or null. Targets are read from their tiles before this tick's step, as a click reads them.
   */
  fire(game: Game, { by, from, color, at }: { by: Player; from: Tile; color: EggColor; at: EggAim }): number | null {
    const target = this.ready(color) > 0 ? pickEggTarget(game, from, at) : null;
    if (target === null) {
      return null;
    }
    const distance = chebyshev(from, target.previousPosition);
    const flight = flightTicks(distance);
    const shot = { color, by, from, target, firedOn: game.ticks, landsOn: game.ticks + flight, distance };
    this.flights.push(shot);
    this.shots.push(shot);
    this.depletions.push({ color, dueOn: game.ticks + DEPLETION_TICKS });
    return flight;
  }

  /** Returns the damage of the eggs that hit the target on the tick after this one. */
  damageNextTick(target: EggTarget, tick: number): number {
    const flights = this.flights.filter((flight) => flight.target === target);
    return flights.reduce((damage, { color, landsOn }) => {
      const hitsOn = color === "red" ? landsOn + 1 : landsOn;
      return hitsOn === tick + 1 ? damage + (color === "red" ? RED_DAMAGE : GREEN_DAMAGE) : damage;
    }, 0);
  }

  /**
   * Readies loaded eggs and takes fired ones out of the count. These go through the scroller's queue, so eggs loaded by a
   * collector with a later turn wait a tick. A stall holds them, so shots during it don't lower the count until it ends,
   * and then loads land first, which can leave the count at 0.
   */
  runQueued(tick: number): void {
    const due = this.depletions.filter(({ dueOn }) => dueOn <= tick);
    this.depletions = this.depletions.filter(({ dueOn }) => dueOn > tick);
    for (const color of EGG_NAMES) {
      this.loaded[color] += this.heldLoads[color];
      this.heldLoads[color] = 0;
      this.notReady[color] = 0;
    }
    for (const { color } of due) {
      this.loaded[color] = Math.max(0, this.loaded[color] - 1);
    }
  }

  /** Applies the hits due this tick. This runs before NPCs act, so a killed NPC goes down on the tick it is hit. */
  land(game: Game): void {
    this.hitPoisoned(game.ticks);
    for (const flight of this.flights) {
      if (flight.color === "green" && flight.landsOn === game.ticks) {
        this.landGreen(game, flight.target);
      } else if (flight.color === "red" && flight.landsOn + 1 === game.ticks) {
        this.landRed(game, flight);
      }
    }
    this.flights = this.flights.filter(({ color, landsOn }) => (color === "red" ? landsOn + 1 : landsOn) > game.ticks);
  }

  private landGreen(game: Game, target: EggTarget): void {
    target.takeHit(GREEN_DAMAGE, game.ticks, POISON);
    // only runners and healers have logged or documented rates, so fighters and rangers use the healers'
    const isRunner = game.runners.list.some((runner) => runner === target);
    const interval = GREEN_POISON_INTERVAL[isRunner ? "runner" : "healer"];
    this.poison.set(target, { interval, nextOn: game.ticks + interval, hitsLeft: GREEN_POISON_HITS });
  }

  private hitPoisoned(tick: number): void {
    for (const [target, poison] of this.poison) {
      if (poison.nextOn === tick) {
        target.takeHit(GREEN_DAMAGE, tick, POISON);
        poison.nextOn += poison.interval;
        poison.hitsLeft--;
        if (poison.hitsLeft === 0) {
          this.poison.delete(target);
        }
      }
    }
  }

  private landRed(game: Game, { target, by }: EggFlight): void {
    target.takeHit(RED_DAMAGE, game.ticks, damageBy(by));
    const npcs: EggTarget[] = [
      ...game.runners.list,
      ...game.healers.list,
      ...game.combat.fighter.list,
      ...game.combat.ranger.list,
    ];
    const near = npcs.filter(
      (npc) => npc !== target && !npc.dying && chebyshev(npc.position, target.position) <= SPLASH_RADIUS,
    );
    // a failed roll hits the rest for 0 as well
    let rolling = true;
    for (const npc of splashOrder(game, near)) {
      rolling &&= game.cannonRng.nextInt(SPLASH_ODDS) === 0;
      npc.takeHit(rolling ? SPLASH_DAMAGE : 0, game.ticks, damageBy(by));
    }
  }
}
