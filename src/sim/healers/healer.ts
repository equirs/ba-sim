import { POISON, type Hit, type HitCause } from "../hits";
import type { Player } from "../player";
import type { Runner } from "../runners/runner";
import type { Tile } from "../tile";

const FOOD_DAMAGE = 4;
const POISON_INTERVAL = 5;
const HITS_PER_POISON_LEVEL = 5;
const REGEN_INTERVAL = 100;

export type HealerTarget =
  { readonly kind: "player"; readonly player: Player } | { readonly kind: "runner"; readonly runner: Runner };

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
  readonly hits: Hit[] = [];
  /** The tick of the next poison hit, which only lands if the healer is poisoned by then. */
  nextPoisonOn: number;
  /** The poison hits at the current damage, which drops after the fifth. */
  poisonHits = 0;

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

  get lastHit(): Hit | null {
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
    this.takeHit(FOOD_DAMAGE, tick, POISON);
  }

  /** Applies a due poison hit, which weakens after every fifth hit, and the natural regeneration. */
  tickPoisonAndRegen(tick: number): void {
    const damage = stepPoison(this, tick, this);
    if (damage > 0) {
      this.takeHit(damage, tick, POISON);
    }
  }

  /**
   * Returns the tick the healer dies on from poison alone, after the tick given, or null if it outlives the poison. It
   * counts on no more food, eggs or hits.
   */
  naturalDeathTick(after: number): number | null {
    if (this.dying) {
      return null;
    }
    const state = this.poisonState();
    for (let tick = after + 1; ; tick++) {
      // stepPoison can regenerate, so its damage applies to the hitpoints after it
      const damage = stepPoison(state, tick, this);
      state.hitpoints = Math.max(state.hitpoints - damage, 0);
      if (state.hitpoints === 0) {
        return tick;
      }
      if (state.poisonDamage === 0) {
        return null;
      }
    }
  }

  private poisonState(): PoisonState {
    const { hitpoints, poisonDamage, poisonHits, nextPoisonOn } = this;
    return { hitpoints, poisonDamage, poisonHits, nextPoisonOn };
  }

  /** Takes a hit, up to the hitpoints left. An egg's splash can hit for 0. */
  takeHit(amount: number, tick: number, cause: HitCause): void {
    if (this.hitpoints === 0) {
      return;
    }
    const dealt = Math.min(amount, this.hitpoints);
    this.hitpoints -= dealt;
    this.hits.push({ amount: dealt, tick, hitpoints: this.hitpoints, ...cause });
  }
}

interface PoisonState {
  hitpoints: number;
  poisonDamage: number;
  poisonHits: number;
  nextPoisonOn: number;
}

interface Spawn {
  readonly spawnedOn: number;
  readonly maxHitpoints: number;
}

// regenerates and advances the poison a tick, and returns the damage of a poison hit due on it
function stepPoison(state: PoisonState, tick: number, { spawnedOn, maxHitpoints }: Spawn): number {
  if ((tick - spawnedOn) % REGEN_INTERVAL === 0 && state.hitpoints < maxHitpoints) {
    state.hitpoints++;
  }
  if (state.poisonDamage === 0 || tick < state.nextPoisonOn) {
    return 0;
  }
  const damage = state.poisonDamage;
  state.nextPoisonOn = tick + POISON_INTERVAL;
  state.poisonHits++;
  if (state.poisonHits === HITS_PER_POISON_LEVEL) {
    state.poisonHits = 0;
    state.poisonDamage--;
  }
  return damage;
}
