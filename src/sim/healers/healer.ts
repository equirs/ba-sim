import type { Player } from "../player";
import type { Runner } from "../runners/runner";
import type { Tile } from "../tile";

const FOOD_DAMAGE = 4;
const POISON_INTERVAL = 5;
const HITS_PER_POISON_LEVEL = 5;
const REGEN_INTERVAL = 100;

export type HealerTarget =
  { readonly kind: "player"; readonly player: Player } | { readonly kind: "runner"; readonly runner: Runner };

/** A hit a healer took, for hitsplats. */
export interface HealerHit {
  readonly amount: number;
  readonly tick: number;
  /** The healer's hitpoints after the hit, which its health bar shows. */
  readonly hitpoints: number;
}

export class Healer {
  previousPosition: Tile;
  /** Where the healer last headed. Nothing clears it, so an idle healer keeps walking there. */
  destination: Tile;
  target: HealerTarget | null = null;
  /** The kind of target the healer last sprayed, which sets what it searches for next. */
  lastSprayed: HealerTarget["kind"] | null = null;
  /** The tick the healer last sprayed, for its spray effect. */
  sprayedOn: number | null = null;
  /** The next tick the healer searches for a target after spraying. */
  nextSearchOn = 0;
  hitpoints: number;
  poisonDamage = 0;
  /** How much poisoned food of the called type the healer has eaten. */
  foodsEaten = 0;
  diedOn: number | null = null;
  /** Ticks until a dead healer leaves the arena. */
  despawnIn: number | null = null;
  readonly hits: HealerHit[] = [];
  /** The tick of the next poison hit, which only lands if the healer is poisoned by then. */
  nextPoisonOn: number;
  private poisonHits = 0;

  constructor(
    /** The spawn order, which also orders healers' actions within a tick. */
    readonly id: number,
    public position: Tile,
    readonly maxHitpoints: number,
    readonly spawnedOn: number,
  ) {
    this.previousPosition = position;
    this.destination = position;
    this.hitpoints = maxHitpoints;
    this.nextPoisonOn = spawnedOn + POISON_INTERVAL;
  }

  /**
   * Returns the lowest hitpoints that fit the health bar, the most a player can tell. Logs put the bar's 30 steps at
   * 1 + 29 * hitpoints / max.
   */
  get estimatedHitpoints(): number {
    if (this.hitpoints <= 0) {
      return 0;
    }
    const step = Math.floor((29 * this.hitpoints) / this.maxHitpoints);
    return Math.max(1, Math.ceil((step * this.maxHitpoints) / 29));
  }

  get lastHit(): HealerHit | null {
    return this.hits.at(-1) ?? null;
  }

  get dying(): boolean {
    return this.diedOn !== null;
  }

  get poisoned(): boolean {
    return this.poisonDamage > 0;
  }

  /**
   * Eats poisoned food, which resets the poison. A healer spawns with its 5-tick timer running, so a first food within
   * 5 ticks of the spawn keeps the spawn's timing, and a later one starts the timer over.
   */
  eatFood(tick: number): void {
    if (!this.poisoned && tick >= this.nextPoisonOn) {
      this.nextPoisonOn = tick + POISON_INTERVAL;
    }
    this.foodsEaten++;
    this.poisonDamage = FOOD_DAMAGE;
    this.poisonHits = 0;
    this.takeHit(FOOD_DAMAGE, tick);
  }

  /** Applies a due poison hit, which weakens after every fifth hit, and the natural regeneration. */
  tickPoisonAndRegen(tick: number): void {
    if ((tick - this.spawnedOn) % REGEN_INTERVAL === 0 && this.hitpoints < this.maxHitpoints) {
      this.hitpoints++;
    }
    if (!this.poisoned || tick < this.nextPoisonOn) {
      return;
    }
    this.takeHit(this.poisonDamage, tick);
    this.nextPoisonOn = tick + POISON_INTERVAL;
    this.poisonHits++;
    if (this.poisonHits === HITS_PER_POISON_LEVEL) {
      this.poisonHits = 0;
      this.poisonDamage--;
    }
  }

  /** Takes a hit, up to the hitpoints left. An egg's splash can hit for 0. */
  takeHit(amount: number, tick: number): void {
    if (this.hitpoints === 0) {
      return;
    }
    const dealt = Math.min(amount, this.hitpoints);
    this.hitpoints -= dealt;
    this.hits.push({ amount: dealt, tick, hitpoints: this.hitpoints });
  }
}
