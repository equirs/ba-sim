import type { Game } from "../game";
import { DEALT_POISON, damageBy, POISON } from "../penance/hits";
import type { Player } from "../player/player";
import { chebyshev, type Tile } from "../tile";
import { pickEggTarget, splashOrder, type EggAim, type EggTarget } from "./egg-targets";

export const EGG_COLORS = ["red", "green", "blue"] as const;
export type EggColor = (typeof EGG_COLORS)[number];

/** The eggs of one color both launchers share at most. */
export const MAX_LOADED_EGGS = 5;
/** Ticks from a shot until its egg leaves the shooter's own count (logs). Everyone else sees it leave at once. */
const SHOOTER_COUNT_LAG = 4;
const DAMAGE: Record<EggColor, number> = { red: 3, green: 1, blue: 0 };
const SPLASH_DAMAGE = 1;
const SPLASH_RADIUS = 3;
const SPLASH_ODDS = 2;
const GREEN_POISON_HITS = 4;
const GREEN_POISON_INTERVAL = { runner: 5, healer: 30 } as const;

const FLIGHT_CYCLES = 100;
const FLIGHT_CYCLES_PER_TILE = 5;
const CYCLES_PER_TICK = 30;

/**
 * Returns the ticks an egg flies, which end when a green egg hits. The egg lands on the first tick after its
 * 100 + 5 * distance client cycles, so a flight of exactly 4 ticks (distance 4) lands on the 5th (user's footage).
 */
export function flightTicks(distance: number): number {
  return Math.floor((FLIGHT_CYCLES + FLIGHT_CYCLES_PER_TILE * distance) / CYCLES_PER_TICK) + 1;
}

/** An egg on its way, which follows its target wherever it goes. Red hits the tick after it lands. */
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

const hitTick = ({ color, landsOn }: EggFlight) => (color === "red" ? landsOn + 1 : landsOn);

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
  private readonly loaded: Record<EggColor, number> = { red: 0, green: 0, blue: 0 };
  private readonly notReady: Record<EggColor, number> = { red: 0, green: 0, blue: 0 };
  private readonly heldLoads: Record<EggColor, number> = { red: 0, green: 0, blue: 0 };
  /** Shots during the scroller's stall, which leave the count when it ends. */
  private readonly heldShots: Record<EggColor, number> = { red: 0, green: 0, blue: 0 };
  private shooterLags: { readonly by: Player; readonly color: EggColor; readonly until: number }[] = [];
  private readonly poison = new Map<EggTarget, GreenPoison>();

  count(color: EggColor): number {
    return this.loaded[color];
  }

  /** Returns the count the player sees after the tick, which still has their own shots of the last 4 ticks. */
  countSeenBy(viewer: Player | null, color: EggColor, tick: number): number {
    const lagging = this.shooterLags.filter((lag) => lag.by === viewer && lag.color === color && lag.until > tick);
    return this.loaded[color] + lagging.length;
  }

  /**
   * Adds eggs up to the limit, and returns how many fit. Eggs loaded during a stall stay out of the count until it ends.
   */
  load(color: EggColor, eggs: number, stalled = false): number {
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
  ready(color: EggColor): number {
    return Math.max(0, this.loaded[color] - this.notReady[color]);
  }

  /**
   * Fires an egg from a launcher, if the count allows and it has a target, and returns the ticks the shooter is stalled,
   * or null. The egg leaves the count at once, unless the scroller is stalled. Targets are read from their tiles before
   * this tick's step, as a click reads them.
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
    if (game.schedule.holdsCannonEvents(game.ticks)) {
      this.heldShots[color]++;
    } else {
      this.loaded[color]--;
      this.shooterLags = this.shooterLags.filter(({ until }) => until > game.ticks);
      this.shooterLags.push({ by, color, until: game.ticks + SHOOTER_COUNT_LAG });
    }
    return flight;
  }

  /** Returns the damage of the eggs that hit the target on the tick after this one. */
  damageNextTick(target: EggTarget, tick: number): number {
    return this.hitsOn(target)
      .filter(({ landsOn }) => landsOn === tick + 1)
      .reduce((total, { damage }) => total + damage, 0);
  }

  /** Returns the eggs flying at the target, with the tick each lands and its damage, not counting a red egg's splash. */
  hitsOn(target: EggTarget): { readonly landsOn: number; readonly damage: number }[] {
    return this.flights
      .filter((flight) => flight.target === target)
      .map((flight) => ({ landsOn: hitTick(flight), damage: DAMAGE[flight.color] }));
  }

  /**
   * Readies loaded eggs and takes out the shots the scroller's stall held. These go through the scroller's queue, so eggs
   * loaded by a collector with a later turn wait a tick. After a stall, loads land first, which can leave the count at 0.
   */
  runQueued(): void {
    for (const color of EGG_COLORS) {
      this.loaded[color] = Math.max(0, this.loaded[color] + this.heldLoads[color] - this.heldShots[color]);
      this.heldLoads[color] = 0;
      this.heldShots[color] = 0;
      this.notReady[color] = 0;
    }
  }

  /**
   * Applies the red and green hits due this tick, which miss a stunned target. This runs before NPCs act, so a killed
   * NPC goes down on the tick it is hit.
   */
  land(game: Game): void {
    this.hitPoisoned(game.ticks);
    for (const flight of this.takeDue(game.ticks, ["red", "green"])) {
      if (flight.target.stun.holds(game.ticks)) {
        continue;
      }
      if (flight.color === "green") {
        this.landGreen(game, flight.target);
      } else {
        this.landRed(game, flight);
      }
    }
  }

  /** Applies the blue eggs that landed this tick. This runs after NPCs act, so one that died this tick can be revived. */
  landBlue(game: Game): void {
    for (const { target, from } of this.takeDue(game.ticks, ["blue"])) {
      if (penance(game).includes(target) && !target.stun.holds(game.ticks)) {
        target.takeBlue(game.ticks, from);
      }
    }
  }

  // removes and returns the flights of the colors that hit by this tick
  private takeDue(tick: number, colors: readonly EggColor[]): EggFlight[] {
    const due = this.flights.filter((flight) => colors.includes(flight.color) && hitTick(flight) <= tick);
    this.flights = this.flights.filter((flight) => !due.includes(flight));
    return due;
  }

  /** Returns whether a green egg's poison still has hits left on the target. */
  poisons(target: EggTarget): boolean {
    return this.poison.has(target);
  }

  private landGreen(game: Game, target: EggTarget): void {
    target.takeHit(DAMAGE.green, game.ticks, DEALT_POISON);
    // only runners and healers have logged or documented rates, so fighters and rangers use the healers'
    const isRunner = game.runners.list.some((runner) => runner === target);
    const interval = GREEN_POISON_INTERVAL[isRunner ? "runner" : "healer"];
    this.poison.set(target, { interval, nextOn: game.ticks + interval, hitsLeft: GREEN_POISON_HITS });
  }

  private hitPoisoned(tick: number): void {
    for (const [target, poison] of this.poison) {
      if (poison.nextOn === tick) {
        target.takeHit(DAMAGE.green, tick, POISON);
        poison.nextOn += poison.interval;
        poison.hitsLeft--;
        if (poison.hitsLeft === 0) {
          this.poison.delete(target);
        }
      }
    }
  }

  private landRed(game: Game, { target, by }: EggFlight): void {
    target.takeHit(DAMAGE.red, game.ticks, damageBy(by));
    const near = penance(game).filter(
      (npc) =>
        npc !== target &&
        !npc.dying &&
        !npc.stun.holds(game.ticks) &&
        chebyshev(npc.position, target.position) <= SPLASH_RADIUS,
    );
    // a failed roll hits the rest for 0 as well
    let rolling = true;
    for (const npc of splashOrder(game, near)) {
      rolling &&= game.cannonRng.nextInt(SPLASH_ODDS) === 0;
      npc.takeHit(rolling ? SPLASH_DAMAGE : 0, game.ticks, damageBy(by));
    }
  }
}

function penance(game: Game): EggTarget[] {
  return [...game.runners.list, ...game.healers.list, ...game.combat.fighter.list, ...game.combat.ranger.list];
}
