import type { HealerNews } from "../calls/needed-calls";
import type { Game } from "../../sim/game";
import type { Healer } from "../../sim/penance/healers/healer";
import type { Player } from "../../sim/player/player";
import type { Tile } from "../../sim/tile";
import type { HealerView } from "../../ba-sim/core/api";
import { viewHealer } from "../views/penance-view-builders";
import { newSighting, type Sighting } from "./sighting";
import { HealerSpawns } from "./healer-spawns";
import type { HealerPlan } from "../healer-plan";
import { cheapestAssignment, RULED_OUT } from "./assignment";
import { barShows, exposed, readableBars } from "./health-bars";
import { afterDamage, barRange, FOOD_DAMAGE, likeliest, narrowed, regenerates, type HealthRange } from "./health-range";
import {
  afterFood,
  afterSplat,
  damageOn,
  expectedHitpoints,
  FOOD_POISON,
  knownDead,
  pairingCosts,
  nextPoisonTick,
  poisonDamageBetween,
  replayPoison,
  seenDamage,
  type PoisonTiming,
  type Remembered,
  unseenHealer,
} from "./healer-matching";

const POISON_INTERVAL = 5;
const NO_BARS_KEPT = 10;
const NO_HEALTH = { low: 0, high: 0 };

/**
 * One player's view of the healers, as they could tell them apart. A healer stays known while in render distance. Back
 * in view, it gets the spawn order that best fits its last tile, health bars and poison splats. Health shows only from
 * bars the player can read.
 */
export class HealerSightings {
  readonly #game: Game;
  readonly #viewer: Player;
  #handles = 0;
  readonly #sightings = new Map<Healer, Sighting>();
  readonly #memory = new Map<number, Remembered>();
  readonly #spawns: HealerSpawns;
  readonly #healerPlayer: boolean;
  #readable = new Set<Healer>();
  #exposed = new Set<Healer>();
  #views: { readonly tick: number; readonly list: readonly HealerView[] } | null = null;

  readonly #seenAt: (player: Player) => Tile;

  /** Takes where the viewer last saw each player, for healers that target one out of render distance. */
  constructor(game: Game, viewer: Player, seenAt: (player: Player) => Tile, plan: HealerPlan | null = null) {
    this.#game = game;
    this.#viewer = viewer;
    this.#seenAt = seenAt;
    this.#healerPlayer = game.participants.some(({ player, role }) => player === viewer && role === "healer");
    this.#spawns = new HealerSpawns(game.healers.counts, plan, this.#healerPlayer);
  }

  /** How many healers the player knows have spawned, dead ones included. */
  get out(): number {
    return this.#spawns.out;
  }

  /** How many healers the player knows have died. */
  get killed(): number {
    return this.#spawns.killed;
  }

  get toSpawn(): number {
    return this.#spawns.toSpawn;
  }

  get missedReserves(): readonly number[] {
    return this.#spawns.missedReserves;
  }

  get healerNews(): HealerNews {
    return this.#spawns.healerNews;
  }

  /** Takes in what the player sees this tick. The game calls it once a tick, before the scripts read. */
  observe(): void {
    const tick = this.#game.ticks;
    const healers = new Set(this.#game.healers.list);
    const inView = this.#game.npcOrder(this.#viewer).filter((npc): npc is Healer => healers.has(npc as Healer));
    this.#endSightings(new Set(inView));
    const sawSpawn = inView.some((healer) => healer.spawnedOn === tick);
    // a healer back in view has no sighting yet, so it may be one remembered alive
    const back = inView.filter((healer) => !this.#sightings.has(healer)).length;
    const alive = inView.filter(({ dying }) => !dying).length + Math.max(0, this.#aliveOutOfView(tick) - back);
    const seen = new Set([...this.#memory.keys(), ...[...this.#sightings.values()].map(({ guess }) => guess)]);
    this.#spawns.observe(this.#game, this.#viewer, { sawSpawn, dead: this.#deadCount(inView), alive, seen });
    for (const healer of inView) {
      if (!this.#sightings.has(healer)) {
        this.#sightings.set(
          healer,
          newSighting(healer, ++this.#handles, tick, () => this.#newestId(healer)),
        );
      }
    }
    this.#readable = readableBars(inView, tick);
    this.#exposed = exposed(inView);
    this.#sightings.forEach((sighting, healer) => this.#see(healer, sighting, tick));
    this.#assign();
    this.#sightings.forEach((sighting, healer) => sighting.certain && this.#remember(healer, sighting));
  }

  // the deaths the player saw, of healers remembered or dying in view
  #deadCount(inView: readonly Healer[]): number {
    const dead = new Set([...this.#memory].filter(([, memory]) => memory.dead).map(([id]) => id));
    let uncertain = 0;
    for (const healer of inView.filter(({ dying }) => dying)) {
      const sighting = this.#sightings.get(healer);
      if (sighting?.certain === true) {
        dead.add(sighting.guess);
      } else {
        uncertain++;
      }
    }
    return dead.size + uncertain;
  }

  // the healer player feeds every healer, so one not fed yet or whose poison likely hasn't used up its health still lives
  #aliveOutOfView(tick: number): number {
    if (!this.#healerPlayer) {
      return 0;
    }
    const held = new Set([...this.#sightings.values()].map(({ guess }) => guess));
    const health = (id: number) => this.#projectedHealth(id, tick);
    const alive = (id: number) => {
      const memory = this.#memory.get(id);
      // one never seen hasn't been fed yet
      return memory === undefined || (!memory.dead && likeliest(health(id) ?? NO_HEALTH) > 0);
    };
    return this.#freeIds(held).filter(alive).length;
  }

  // the spawn order of a fresh spawn, counting it as missed unless the newest counted spawn came on its tick
  #newestId(healer: Healer): number {
    const newest = this.#spawns.out;
    const held = [...this.#sightings.values()].some(({ guess }) => guess === newest);
    if (held || this.#spawns.spawnedOn(newest) !== healer.spawnedOn) {
      this.#spawns.fillIn(1);
    }
    return this.#spawns.out;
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

  // takes in the healer's readable health bar, poison splats and food landing on the tick
  #see(healer: Healer, sighting: Sighting, tick: number): void {
    sighting.lastPosition = healer.position;
    sighting.lastSeenOn = tick;
    const readable = this.#readable.has(healer) && barShows(healer, tick);
    if (this.#exposed.has(healer) && !barShows(healer, tick)) {
      // the latest are enough, as a bar shows for 10 ticks
      sighting.evidence.noBars.splice(0, sighting.evidence.noBars.length - NO_BARS_KEPT, tick);
    }
    this.#trackHealth(healer, sighting, readable, tick);
    if (readable && sighting.bar?.hitpoints !== healer.estimatedHitpoints) {
      sighting.bar = { hitpoints: healer.estimatedHitpoints, tick };
      sighting.evidence.bars.push(sighting.bar);
    }
    const seen = readable ? healer.hits.filter((hit) => hit.tick === tick) : [];
    sighting.otherDamage += seen.filter(({ style }) => style !== "poison").reduce((sum, { amount }) => sum + amount, 0);
    const splats = seen.filter(({ style, npcTurn }) => style === "poison" && npcTurn === true);
    for (const { amount } of splats) {
      sighting.evidence.splats.push({ damage: amount, tick });
      sighting.poisonEvents.push({ kind: "splat", damage: amount, tick });
      sighting.poison = afterSplat(this.#poisonOf(sighting), amount, tick);
    }
    if (healer.foodsEaten > sighting.foodsEaten) {
      this.#seeFood(sighting, healer.foodsEaten - sighting.foodsEaten, tick);
    }
    sighting.foodsEaten = healer.foodsEaten;
  }

  // takes the splats seen off the health, or the poison hit and food expected when the splats don't show
  #trackHealth(healer: Healer, sighting: Sighting, readable: boolean, tick: number): void {
    const max = healer.maxHitpoints;
    const regen = regenerates(this.#spawnedOn(sighting, tick), tick) ? 1 : 0;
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
    return afterDamage(memory.health, damage, this.#game.healers.counts.hitpoints);
  }

  #seeFood(sighting: Sighting, foods: number, tick: number): void {
    sighting.foods += foods;
    sighting.poisonEvents.push({ kind: "food", tick });
    sighting.poison = afterFood(this.#poisonOf(sighting), this.#spawnedOn(sighting, tick), tick);
  }

  // the guess's spawn tick, or the sighting's first for a healer with no guess
  #spawnedOn(sighting: Sighting, tick: number): number {
    return this.#spawns.spawnedOn(sighting.guess) ?? Math.min(sighting.evidence.fromTick, tick);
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
      seen: true,
    });
    sighting.foods = 0;
  }

  // what the player remembers of the spawn order, or a healer fresh from the spawn for one never seen
  #remembered(id: number): Remembered {
    return this.#memory.get(id) ?? unseenHealer(this.#game.layout.healerSpawn, this.#spawns.spawnedOn(id) ?? 0);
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
    const remembered = (id: number) => this.#remembered(id);
    const free = this.#freeIds(held).filter((id) => !remembered(id).dead);
    // more healers in view than spawn orders left means spawns the player missed
    this.#spawns.fillIn(Math.max(0, unknown.length - free.length));
    let { ids, costs } = this.#costs(unknown, held);
    // a healer that fits no spawn order left is one the player missed spawning
    const unfit = costs.filter((row) => row.every((cost) => cost >= RULED_OUT)).length;
    if (unfit > 0) {
      this.#spawns.fillIn(unfit);
      ({ ids, costs } = this.#costs(unknown, held));
    }
    const picks = cheapestAssignment(costs);
    unknown.forEach((sighting, row) => {
      const guess = ids[picks[row]!] ?? 0;
      if (guess !== sighting.guess) {
        const known = this.#projectedHealth(guess, this.#game.ticks);
        sighting.health = known === null ? sighting.health : narrowed(known, sighting.health ?? known);
        const start = this.#memory.get(guess)?.poison ?? null;
        sighting.poison = replayPoison(start, sighting.poisonEvents, this.#spawns.spawnedOn(guess) ?? 0);
      }
      sighting.guess = guess;
      sighting.certain = costs[row]!.filter((cost) => cost < RULED_OUT).length === 1 && sighting.guess !== 0;
    });
  }

  // the free spawn orders, and the cost of pairing each sighting with each
  #costs(unknown: readonly Sighting[], held: ReadonlySet<number>): { ids: number[]; costs: number[][] } {
    const ids = this.#freeIds(held);
    const seenDead = [...this.#memory.values()].filter((memory) => knownDead(memory, this.#game.ticks)).length;
    const pairing = { remembered: (id: number) => this.#remembered(id), unseenDeaths: this.#spawns.killed - seenDead };
    return { ids, costs: pairingCosts(unknown, ids, this.#game.healers.counts.hitpoints, pairing) };
  }

  #freeIds(held: ReadonlySet<number>): number[] {
    return Array.from({ length: this.#spawns.out }, (_, i) => i + 1).filter((id) => !held.has(id));
  }

  // a player target shows on the tile the viewer last saw that player
  #target({ target }: Healer): HealerView["target"] {
    if (target === null) {
      return null;
    }
    return target.kind === "player"
      ? { kind: "player", position: this.#seenAt(target.player) }
      : { kind: "runner", id: target.runner.id };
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
    const spawnedOn = this.#spawnedOn(sighting, tick);
    // a hurt healer took food, so with no splat seen yet it counts as freshly poisoned, on a timer not yet seen
    const unseenPoison = poison === null && hitpoints < max - sighting.otherDamage;
    const nextHit = unseenPoison ? tick + POISON_INTERVAL : nextPoisonTick(poison, spawnedOn, tick);
    return {
      ...viewHealer(this.#game, healer),
      target: this.#target(healer),
      id: sighting.guess,
      sighting: sighting.handle,
      idCertain: sighting.certain,
      hitpoints,
      estimatedHitpoints: hitpoints,
      poisonDamage: unseenPoison ? FOOD_POISON : poison === null ? 0 : damageOn(poison, nextHit),
      nextPoisonHit: nextHit,
      foodsEaten: remembered.foods + sighting.foods,
      spawnedOn,
      zoneEnteredOn: Math.max(this.#game.zoneEntries.tickOf(healer), sighting.evidence.fromTick),
    };
  }
}
