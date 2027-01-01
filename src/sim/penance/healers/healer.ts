import { Stun } from "../../cannon/stun";
import { DEALT_POISON, hitLands, POISON, recordHit, type Hit, type HitCause } from "../hits";
import type { Player } from "../../player/player";
import { SPAWN_FACING } from "../facing";
import {
  FOOD_DAMAGE,
  HEALER_REGEN_INTERVAL_TICKS,
  HITS_PER_POISON_LEVEL,
  POISON_INTERVAL_TICKS,
} from "../../../ba-sim/mechanics";
import type { Runner } from "../runners/runner";
import type { Tile } from "../../tile";
import type { PenanceStep } from "../trail";

/** The damage of a green egg's hit and of each poison hit after it. */
export const GREEN_DAMAGE = 1;

export type HealerTarget =
  { readonly kind: "player"; readonly player: Player } | { readonly kind: "runner"; readonly runner: Runner };

export class Healer {
  /** Its number among all penance, which orders their turns. */
  index = 0;
  previousPosition: Tile;
  /** Every step it has taken, oldest first. */
  readonly trail: PenanceStep[] = [];
  /** Where the healer last headed. Nothing clears it, so an idle healer keeps walking there. */
  destination: Tile;
  target: HealerTarget | null = null;
  /** The way its model faces, in degrees clockwise from north. */
  facing = SPAWN_FACING;
  /** How many targets it has taken, which picks its next forced lure. */
  targetsTaken = 0;
  /** The kind of target the healer last sprayed, which sets what it searches for next. */
  lastSprayed: HealerTarget["kind"] | null = null;
  /** The tick the healer last sprayed, for its spray effect. */
  sprayedOn: number | null = null;
  /** Whether a worst-case roam picked its far destination since the healer last took a target. */
  narniaPicked = false;
  /** The next tick the healer searches for a target after spraying. */
  nextSearchOn = 0;
  hitpoints: number;
  poisonDamage = 0;
  /** How much poisoned food of the called type the healer has eaten. */
  foodsEaten = 0;
  diedOn: number | null = null;
  /** The tick its death animation starts, 2 ticks before it despawns. */
  animatesOn: number | null = null;
  /** The tick of its latest step. */
  steppedOn: number | null = null;
  /** Ticks until a dead healer leaves the arena. */
  despawnIn: number | null = null;
  /** Whether a death already counted toward the wave's kills, which a zombie from a blue egg keeps. */
  deathCounted = false;
  /** Whether a blue egg revived the healer at 0 hitpoints. It can't die again until it regenerates. */
  zombie = false;
  readonly stun = new Stun();
  /** The tick regeneration counts its 100-tick steps from, which blue eggs push back. */
  regenFrom: number;
  readonly hits: Hit[] = [];
  /** The tick of the next poison hit, which only lands if the healer is poisoned by then. */
  nextPoisonOn: number;
  /** The poison hits at the current damage, which drops after the fifth. */
  poisonHits = 0;
  /** The green egg hits left on the food poison's timer, which come every 5 ticks instead of 30. */
  greenHits = 0;
  /** Whether the poison timer runs without food poison, as it does once a green egg's poison moved to it. */
  timerRuns = false;

  constructor(
    /** The spawn order among healers, from 1. */
    readonly id: number,
    public position: Tile,
    readonly maxHitpoints: number,
    readonly spawnedOn: number,
  ) {
    this.previousPosition = position;
    this.destination = position;
    this.hitpoints = maxHitpoints;
    this.nextPoisonOn = spawnedOn + POISON_INTERVAL_TICKS;
    // a 6s healer regenerates at 66.6s
    this.regenFrom = spawnedOn + 1;
  }

  /** Returns the lowest hitpoints that fit the health bar, the most a player can tell from it. */
  get estimatedHitpoints(): number {
    return barHitpoints(this.hitpoints, this.maxHitpoints);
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
   * 5 ticks of the spawn keeps the spawn's timing, and a later one starts the timer over. A timer that ran a green
   * egg's hits keeps its timing too, and the food replaces those hits.
   */
  eatFood(tick: number): void {
    if (!this.poisoned && !this.timerRuns && tick >= this.nextPoisonOn) {
      this.nextPoisonOn = tick + POISON_INTERVAL_TICKS;
    }
    this.timerRuns = false;
    this.greenHits = 0;
    this.foodsEaten++;
    this.poisonDamage = FOOD_DAMAGE;
    this.poisonHits = 0;
    this.takeHit(FOOD_DAMAGE, tick, DEALT_POISON);
  }

  /** Takes over a green egg's hits, with the first on the tick given and the rest every 5 ticks. */
  startGreenHits(hits: number, firstOn: number): void {
    this.greenHits = hits;
    this.nextPoisonOn = firstOn;
    this.timerRuns = true;
  }

  /** Applies a due poison hit, which weakens after every fifth hit, and the natural regeneration. */
  tickPoisonAndRegen(tick: number): void {
    const before = this.hitpoints;
    const damage = stepPoison(this, tick, this);
    this.zombie &&= this.hitpoints === before;
    if (damage > 0) {
      this.takeHit(damage, tick, POISON);
    }
  }

  /**
   * Takes a blue egg that landed this tick, after the healer acted. The stun holds back its regeneration and searches.
   * A dead healer becomes a zombie that heads for the launcher, and a blue on its last tick before despawning holds
   * regeneration back a tick more.
   */
  takeBlue(tick: number, launcher: Tile): void {
    const ticks = this.stun.start(tick);
    this.regenFrom += ticks;
    if (this.despawnIn !== null) {
      this.regenFrom += this.despawnIn === 1 ? 1 : 0;
      this.diedOn = null;
      this.animatesOn = null;
      this.despawnIn = null;
      this.deathCounted = true;
      this.zombie = true;
      this.destination = launcher;
    } else if (this.nextSearchOn > tick) {
      this.nextSearchOn += ticks;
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
    let zombie = this.zombie;
    for (let tick = after + 1; ; tick++) {
      // stepPoison can regenerate, so its damage applies to the hitpoints after it
      const before = state.hitpoints;
      const damage = stepPoison(state, tick, this);
      zombie &&= state.hitpoints === before;
      state.hitpoints = Math.max(state.hitpoints - damage, 0);
      if (state.hitpoints === 0 && !zombie) {
        return tick;
      }
      if (state.poisonDamage === 0 && state.greenHits === 0) {
        return null;
      }
    }
  }

  private poisonState(): PoisonState {
    const { hitpoints, poisonDamage, poisonHits, nextPoisonOn, greenHits, timerRuns } = this;
    return { hitpoints, poisonDamage, poisonHits, nextPoisonOn, greenHits, timerRuns };
  }

  /** Takes a hit, up to the hitpoints left. An egg's splash can hit for 0, and so does a hit after the killing one. */
  takeHit(amount: number, tick: number, cause: HitCause): void {
    if (hitLands(this, tick)) {
      recordHit(this, amount, tick, cause);
    }
  }
}

interface PoisonState {
  hitpoints: number;
  poisonDamage: number;
  poisonHits: number;
  nextPoisonOn: number;
  greenHits: number;
  readonly timerRuns: boolean;
}

interface Regen {
  readonly regenFrom: number;
  readonly maxHitpoints: number;
  readonly zombie: boolean;
}

// regenerates and advances the poison a tick, and returns the damage of a poison hit due on it. A healer a player
// brought to 0 hitpoints doesn't regenerate in the tick before it dies; a zombie does
function stepPoison(state: PoisonState, tick: number, { regenFrom, maxHitpoints, zombie }: Regen): number {
  const regenerates = state.hitpoints < maxHitpoints && (state.hitpoints > 0 || zombie);
  if (tick > regenFrom && (tick - regenFrom) % HEALER_REGEN_INTERVAL_TICKS === 0 && regenerates) {
    state.hitpoints++;
  }
  if ((state.poisonDamage === 0 && !state.timerRuns) || tick < state.nextPoisonOn) {
    return 0;
  }
  state.nextPoisonOn = tick + POISON_INTERVAL_TICKS;
  return state.poisonDamage > 0 ? foodPoisonHit(state) : greenHit(state);
}

function greenHit(state: PoisonState): number {
  if (state.greenHits === 0) {
    return 0;
  }
  state.greenHits--;
  return GREEN_DAMAGE;
}

function foodPoisonHit(state: PoisonState): number {
  const damage = state.poisonDamage;
  state.poisonHits++;
  if (state.poisonHits === HITS_PER_POISON_LEVEL) {
    state.poisonHits = 0;
    state.poisonDamage--;
  }
  return damage;
}

/**
 * Returns the lowest hitpoints that fit the health bar of an NPC with the hitpoints. The bar's 30 steps show 1 + 29 *
 * hitpoints / max.
 */
export function barHitpoints(hitpoints: number, maxHitpoints: number): number {
  if (hitpoints <= 0) {
    return 0;
  }
  const step = Math.floor((29 * hitpoints) / maxHitpoints);
  return Math.max(1, Math.ceil((step * maxHitpoints) / 29));
}
