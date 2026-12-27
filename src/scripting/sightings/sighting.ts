import type { Healer } from "../../sim/penance/healers/healer";
import type { Tile } from "../../sim/tile";
import type { BarReading, Evidence, PoisonEvent, PoisonTiming, Splat } from "./healer-matching";
import type { HealthRange } from "./health-range";

/** A healer in the player's view since it last came into it, and who the player takes it to be. */
export interface Sighting {
  readonly handle: number;
  /** The spawn order the player takes it to have, or 0 before any fits. */
  guess: number;
  certain: boolean;
  readonly evidence: Evidence & { bars: BarReading[]; splats: Splat[]; noBars: number[] };
  // what the player saw of it, which goes into the memory of its guess once the guess is certain or it leaves view
  lastPosition: Tile;
  lastSeenOn: number;
  bar: BarReading | null;
  poison: PoisonTiming | null;
  health: HealthRange | null;
  // the splats and food seen, to work the poison out again from another guess's memory
  readonly poisonEvents: PoisonEvent[];
  foods: number;
  // the damage of the egg and attack splats seen, which isn't food's
  otherDamage: number;
  // the healer's food count when last seen, to spot food landing
  foodsEaten: number;
}

/** Returns the sighting of a healer coming into view, known for sure if it spawned just now. */
export function newSighting(healer: Healer, handle: number, tick: number, newestId: () => number): Sighting {
  const spawning = isSpawning(healer, tick);
  return {
    handle,
    guess: spawning ? newestId() : 0,
    certain: spawning,
    evidence: { from: healer.position, fromTick: tick, dying: healer.dying, bars: [], splats: [], noBars: [] },
    lastPosition: healer.position,
    lastSeenOn: tick,
    bar: null,
    poison: null,
    health: spawning ? { low: healer.maxHitpoints, high: healer.maxHitpoints } : null,
    poisonEvents: [],
    foods: 0,
    otherDamage: 0,
    foodsEaten: healer.foodsEaten,
  };
}

/** Returns whether the healer is fresh from its spawn, which shows from its full health at the spawn tile. */
export function isSpawning(healer: Healer, tick: number): boolean {
  return tick - healer.spawnedOn <= 1;
}
