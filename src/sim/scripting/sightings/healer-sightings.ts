import type { Game } from "../../game";
import type { Healer } from "../../penance/healers/healer";
import type { Player } from "../../player/player";
import type { Tile } from "../../tile";
import type { HealerView } from "../module/core/api";
import { HEALER_SPAWN } from "../module/tiles";
import { viewHealer } from "../penance-view-builders";
import { barShows, readableBars } from "./health-bars";
import { afterDamage, barRange, FOOD_DAMAGE, likeliest, narrowed, regenerates, type HealthRange } from "./health-range";
import {
  afterFood,
  afterSplat,
  cheapestAssignment,
  damageOn,
  expectedHitpoints,
  matchCost,
  nextHitAfter,
  poisonDamageBetween,
  replayPoison,
  RULED_OUT,
  type BarReading,
  type Evidence,
  type PoisonEvent,
  type PoisonTiming,
  type Remembered,
} from "./healer-matching";

const POISON_INTERVAL = 5;

/** A healer in the player's view since it last came into it, and who the player takes it to be. */
interface Sighting {
  readonly handle: number;
  /** The spawn order the player takes it to have, or 0 before any fits. */
  guess: number;
  certain: boolean;
  readonly evidence: Evidence & { bars: BarReading[]; splats: { damage: number; tick: number }[] };
  // what the player saw of it, which goes into the memory of its guess once the guess is certain or it leaves view
  lastPosition: Tile;
  lastSeenOn: number;
  bar: BarReading | null;
  poison: PoisonTiming | null;
  health: HealthRange | null;
  // the splats and food seen, to work the poison out again from another guess's memory
  readonly poisonEvents: PoisonEvent[];
  foods: number;
  // the healer's food count when last seen, to spot food landing
  foodsEaten: number;
}

/**
 * One player's view of the healers, as they could tell them apart: a healer stays known while it stays in render
 * distance, and once back in view it gets the spawn order that best fits where it was last seen, its health bars and
 * its poison splats. Health shows only from bars the player can read.
 */
export class HealerSightings {
  readonly #game: Game;
  readonly #viewer: Player;
  #handles = 0;
  readonly #sightings = new Map<Healer, Sighting>();
  readonly #memory = new Map<number, Remembered>();
  readonly #spawnedOn = new Map<number, number>();
  #readable = new Set<Healer>();
  #views: { readonly tick: number; readonly list: readonly HealerView[] } | null = null;

  constructor(game: Game, viewer: Player) {
    this.#game = game;
    this.#viewer = viewer;
  }

  /** Takes in what the player sees this tick. The game calls it once a tick, before the scripts read. */
  observe(): void {
    const tick = this.#game.ticks;
    const healers = new Set(this.#game.healers.list);
    healers.forEach(({ id, spawnedOn }) => this.#spawnedOn.set(id, spawnedOn));
    const inView = this.#game.npcOrder(this.#viewer).filter((npc): npc is Healer => healers.has(npc as Healer));
    this.#endSightings(new Set(inView));
    for (const healer of inView) {
      if (!this.#sightings.has(healer)) {
        this.#sightings.set(healer, this.#begin(healer, tick));
      }
    }
    this.#readable = readableBars(inView, tick);
    this.#sightings.forEach((sighting, healer) => this.#see(healer, sighting, tick));
    this.#assign();
    this.#sightings.forEach((sighting, healer) => sighting.certain && this.#remember(healer, sighting));
  }

  /** Returns the healers in view as the player takes them to be, by the spawn order guessed. */
  get views(): readonly HealerView[] {
    const tick = this.#game.ticks;
    if (this.#views?.tick !== tick) {
      const list = [...this.#sightings].map(([healer, sighting]) => this.#view(healer, sighting, tick));
      this.#views = { tick, list: Object.freeze(list.sort((a, b) => a.id - b.id)) };
    }
    return this.#views.list;
  }

  /** Returns the true spawn order of the healer in view the player takes to have the guessed one, or null. */
  trueId(guess: number): number | null {
    const found = [...this.#sightings].find(([, sighting]) => sighting.guess === guess);
    return found === undefined ? null : found[0].id;
  }

  #begin(healer: Healer, tick: number): Sighting {
    // a healer seen spawning is known
    const spawning = tick - healer.spawnedOn <= 1;
    return {
      handle: ++this.#handles,
      guess: spawning ? healer.id : 0,
      certain: spawning,
      evidence: { from: healer.position, fromTick: tick, bars: [], splats: [] },
      lastPosition: healer.position,
      lastSeenOn: tick,
      bar: null,
      poison: null,
      health: spawning ? { low: healer.maxHitpoints, high: healer.maxHitpoints } : null,
      poisonEvents: [],
      foods: 0,
      foodsEaten: healer.foodsEaten,
    };
  }

  // takes in the healer's readable health bar, poison splats and food landing on the tick
  #see(healer: Healer, sighting: Sighting, tick: number): void {
    sighting.lastPosition = healer.position;
    sighting.lastSeenOn = tick;
    const readable = this.#readable.has(healer) && barShows(healer, tick);
    this.#trackHealth(healer, sighting, readable, tick);
    if (readable && sighting.bar?.hitpoints !== healer.estimatedHitpoints) {
      sighting.bar = { hitpoints: healer.estimatedHitpoints, tick };
      sighting.evidence.bars.push(sighting.bar);
    }
    const splats = healer.hits.filter((hit) => hit.tick === tick && hit.style === "poison" && hit.npcTurn === true);
    for (const { amount } of readable ? splats : []) {
      sighting.evidence.splats.push({ damage: amount, tick });
      sighting.poisonEvents.push({ kind: "splat", damage: amount, tick });
      sighting.poison = afterSplat(this.#poisonOf(sighting), amount, tick);
    }
    if (healer.foodsEaten > sighting.foodsEaten) {
      this.#seeFood(healer, sighting, healer.foodsEaten - sighting.foodsEaten, tick);
    }
    sighting.foodsEaten = healer.foodsEaten;
  }

  // takes the splats seen off the health, or the poison hit and food expected when the splats don't show
  #trackHealth(healer: Healer, sighting: Sighting, readable: boolean, tick: number): void {
    const max = healer.maxHitpoints;
    const regen = regenerates(this.#spawnedOn.get(sighting.guess) ?? healer.spawnedOn, tick) ? 1 : 0;
    const damage = readable ? seenDamage(healer, tick) : this.#expectedDamage(healer, sighting, tick);
    const health = sighting.health === null ? null : afterDamage(sighting.health, damage - regen, max);
    sighting.health = readable ? narrowed(health, barRange(healer.estimatedHitpoints, max)) : health;
  }

  #expectedDamage(healer: Healer, sighting: Sighting, tick: number): number {
    const poison = this.#poisonOf(sighting);
    const fed = (healer.foodsEaten - sighting.foodsEaten) * FOOD_DAMAGE;
    return fed + poisonDamageBetween(poison, tick - 1, tick);
  }

  // the remembered health of the spawn order, less the poison expected since
  #projectedHealth(id: number, tick: number): HealthRange | null {
    const memory = this.#memory.get(id);
    if (memory?.health == null) {
      return null;
    }
    const damage = poisonDamageBetween(memory.poison, memory.health.tick, tick);
    return afterDamage(memory.health, damage, this.#game.healers.list[0]?.maxHitpoints ?? memory.health.high);
  }

  #seeFood(healer: Healer, sighting: Sighting, foods: number, tick: number): void {
    sighting.foods += foods;
    sighting.poisonEvents.push({ kind: "food", tick });
    const spawnedOn = this.#spawnedOn.get(sighting.guess) ?? healer.spawnedOn;
    sighting.poison = afterFood(this.#poisonOf(sighting), spawnedOn, tick);
  }

  #poisonOf(sighting: Sighting): PoisonTiming | null {
    return sighting.poison ?? this.#memory.get(sighting.guess)?.poison ?? null;
  }

  // the sightings that left view go into the memory of their guess, dead if they were dying
  #endSightings(inView: ReadonlySet<Healer>): void {
    for (const [healer, sighting] of this.#sightings) {
      if (!inView.has(healer)) {
        this.#remember(healer, sighting);
        this.#sightings.delete(healer);
      }
    }
  }

  #remember(healer: Healer, sighting: Sighting): void {
    if (sighting.guess === 0) {
      return;
    }
    const before = this.#remembered(sighting.guess);
    this.#memory.set(sighting.guess, {
      position: sighting.lastPosition,
      seenOn: sighting.lastSeenOn,
      bar: sighting.bar ?? before.bar,
      poison: sighting.poison ?? before.poison,
      health: sighting.health === null ? before.health : { ...sighting.health, tick: sighting.lastSeenOn },
      foods: before.foods + sighting.foods,
      dead: healer.dying,
    });
    sighting.foods = 0;
  }

  // what the player remembers of the spawn order, or a healer fresh from the spawn for one never seen
  #remembered(id: number): Remembered {
    return (
      this.#memory.get(id) ?? {
        position: HEALER_SPAWN,
        seenOn: this.#spawnedOn.get(id) ?? 0,
        bar: null,
        poison: null,
        health: null,
        foods: 0,
        dead: false,
      }
    );
  }

  /**
   * Gives each sighting not yet known the spawn order that fits the sightings best, from those spawned that no known
   * sighting holds and that the player didn't see die. A sighting becomes known once only one fits it.
   */
  #assign(): void {
    const unknown = [...this.#sightings.values()].filter(({ certain }) => !certain);
    if (unknown.length === 0) {
      return;
    }
    const held = new Set([...this.#sightings.values()].filter(({ certain }) => certain).map(({ guess }) => guess));
    const ids = Array.from({ length: this.#game.healers.out }, (_, i) => i + 1).filter((id) => !held.has(id));
    const max = this.#game.healers.list[0]?.maxHitpoints ?? 0;
    const costs = unknown.map((sighting) => ids.map((id) => matchCost(this.#remembered(id), sighting.evidence, max)));
    const picks = cheapestAssignment(costs);
    unknown.forEach((sighting, row) => {
      const guess = ids[picks[row]!] ?? 0;
      if (guess !== sighting.guess) {
        const known = this.#projectedHealth(guess, this.#game.ticks);
        sighting.health = known === null ? sighting.health : narrowed(known, sighting.health ?? known);
        const start = this.#memory.get(guess)?.poison ?? null;
        sighting.poison = replayPoison(start, sighting.poisonEvents, this.#spawnedOn.get(guess) ?? 0);
      }
      sighting.guess = guess;
      sighting.certain = costs[row]!.filter((cost) => cost < RULED_OUT).length === 1 && sighting.guess !== 0;
    });
  }

  #view(healer: Healer, sighting: Sighting, tick: number): HealerView {
    const remembered = this.#remembered(sighting.guess);
    const max = healer.maxHitpoints;
    const readable = this.#readable.has(healer) && barShows(healer, tick);
    const bar = sighting.bar ?? remembered.bar;
    const poison = this.#poisonOf(sighting);
    const health = sighting.health ?? this.#projectedHealth(sighting.guess, tick);
    const hitpoints =
      health !== null
        ? likeliest(health)
        : readable
          ? healer.estimatedHitpoints
          : expectedHitpoints({ ...remembered, bar, poison }, max, tick);
    const nextHit = poison === null ? tick + POISON_INTERVAL : nextHitAfter(poison, tick);
    return {
      ...viewHealer(this.#game, healer),
      id: sighting.guess,
      sighting: sighting.handle,
      idCertain: sighting.certain,
      hitpoints,
      estimatedHitpoints: hitpoints,
      poisonDamage: poison === null ? 0 : damageOn(poison, nextHit),
      nextPoisonHit: nextHit,
      foodsEaten: remembered.foods + sighting.foods,
      spawnedOn: this.#spawnedOn.get(sighting.guess) ?? healer.spawnedOn,
    };
  }
}

function seenDamage(healer: Healer, tick: number): number {
  return healer.hits.filter((hit) => hit.tick === tick).reduce((sum, { amount }) => sum + amount, 0);
}
