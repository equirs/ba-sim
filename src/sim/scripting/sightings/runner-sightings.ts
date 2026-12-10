import type { Game } from "../../game";
import type { Runner } from "../../penance/runners/runner";
import type { Player } from "../../player/player";
import { chebyshev, type Tile } from "../../tile";
import type { RunnerView } from "../module/core/api";
import { viewRunner } from "../penance-view-builders";
import { cheapestAssignment, RULED_OUT } from "./healer-matching";

// runners walk a tile a tick
const WALK = 1;
// what a pairing costs a tile away from where the runner was last seen, so the nearer one wins an even pairing
const PER_TILE = 0.05;
// what a pairing costs when the hitpoints differ from those remembered, as eggs and sprays change them out of view
const HITPOINTS_MISS = 1;
// what pairing with a runner the kill count says likely died out of view costs
const LIKELY_DEAD = 10;

interface RunnerSighting {
  readonly handle: number;
  /** The spawn order the player takes it to have, or 0 before any fits. */
  guess: number;
  certain: boolean;
  readonly from: Tile;
  readonly fromTick: number;
}

interface RememberedRunner {
  readonly position: Tile;
  readonly seenOn: number;
  readonly hitpoints: number | null;
  readonly dead: boolean;
}

/**
 * One player's view of the runners, as they could tell them apart: a runner stays known while it stays in render
 * distance, and once back in view it gets the spawn order that best fits where it could have walked since it was last
 * seen and its hitpoints.
 */
export class RunnerSightings {
  readonly #game: Game;
  readonly #viewer: Player;
  #handles = 0;
  readonly #sightings = new Map<Runner, RunnerSighting>();
  readonly #memory = new Map<number, RememberedRunner>();
  readonly #spawnedOn = new Map<number, number>();
  #views: { readonly tick: number; readonly list: readonly RunnerView[] } | null = null;

  constructor(game: Game, viewer: Player) {
    this.#game = game;
    this.#viewer = viewer;
  }

  /** Takes in what the player sees this tick. The game calls it once a tick, before the scripts read. */
  observe(): void {
    const tick = this.#game.ticks;
    const runners = new Set(this.#game.runners.list);
    runners.forEach(({ id, spawnedOn }) => this.#spawnedOn.set(id, spawnedOn));
    const inView = new Set(
      this.#game.npcOrder(this.#viewer).filter((npc): npc is Runner => runners.has(npc as Runner)),
    );
    for (const [runner, sighting] of this.#sightings) {
      if (!inView.has(runner)) {
        this.#remember(runner, sighting);
        this.#sightings.delete(runner);
      }
    }
    for (const runner of inView) {
      if (!this.#sightings.has(runner)) {
        // a runner seen spawning is known
        const spawning = tick - runner.spawnedOn <= 1;
        const guess = spawning ? runner.id : 0;
        this.#sightings.set(runner, {
          handle: ++this.#handles,
          guess,
          certain: spawning,
          from: runner.position,
          fromTick: tick,
        });
      }
    }
    this.#assign();
    this.#sightings.forEach((sighting, runner) => sighting.certain && this.#remember(runner, sighting));
  }

  /** Returns the runners in view as the player takes them to be, by the spawn order guessed. */
  get views(): readonly RunnerView[] {
    const tick = this.#game.ticks;
    if (this.#views?.tick !== tick) {
      const list = [...this.#sightings].map(([runner, sighting]) => this.#view(runner, sighting));
      this.#views = { tick, list: Object.freeze(list.sort((a, b) => a.id - b.id)) };
    }
    return this.#views.list;
  }

  /** Returns the true spawn order of the runner in view the player takes to have the guessed one, or null. */
  trueId(guess: number): number | null {
    const found = [...this.#sightings].find(([, sighting]) => sighting.guess === guess);
    return found === undefined ? null : found[0].id;
  }

  /** Returns the spawn order the player takes the runner with the true one to have, or 0 if it's out of view. */
  guessOf(trueId: number): number {
    const found = [...this.#sightings].find(([runner]) => runner.id === trueId);
    return found === undefined ? 0 : found[1].guess;
  }

  #remember(runner: Runner, sighting: RunnerSighting): void {
    if (sighting.guess !== 0) {
      const { position, hitpoints, dying } = runner;
      this.#memory.set(sighting.guess, { position, seenOn: this.#game.ticks, hitpoints, dead: dying });
    }
  }

  // what the player remembers of the spawn order, or a runner fresh from the spawn for one never seen
  #remembered(id: number): RememberedRunner {
    const fresh = { position: this.#game.layout.runnerSpawn, hitpoints: null, dead: false };
    return this.#memory.get(id) ?? { ...fresh, seenOn: this.#spawnedOn.get(id) ?? 0 };
  }

  // gives each sighting not yet known the spawn order that fits the sightings best, from those no known one holds
  #assign(): void {
    const sightings = [...this.#sightings].filter(([, { certain }]) => !certain);
    if (sightings.length === 0) {
      return;
    }
    const held = new Set([...this.#sightings.values()].filter(({ certain }) => certain).map(({ guess }) => guess));
    const ids = [...this.#spawnedOn.keys()].sort((a, b) => a - b).filter((id) => !held.has(id));
    const deaths = this.#unseenDeaths(ids);
    const costs = sightings.map(([runner, sighting]) =>
      ids.map((id) => runnerCost(this.#remembered(id), sighting, runner) + (deaths.has(id) ? LIKELY_DEAD : 0)),
    );
    const picks = cheapestAssignment(costs);
    sightings.forEach(([, sighting], row) => {
      sighting.guess = ids[picks[row]!] ?? 0;
      sighting.certain = costs[row]!.filter((cost) => cost < RULED_OUT).length === 1 && sighting.guess !== 0;
    });
  }

  // the oldest runners not seen dead, for the deaths the kill count shows but the player didn't see
  #unseenDeaths(ids: readonly number[]): Set<number> {
    const seenDead = [...this.#memory.values()].filter(({ dead }) => dead).length;
    const unseen = this.#game.runners.killed - seenDead;
    return new Set(ids.filter((id) => !this.#remembered(id).dead).slice(0, Math.max(0, unseen)));
  }

  #view(runner: Runner, sighting: RunnerSighting): RunnerView {
    return {
      ...viewRunner(this.#game, runner),
      id: sighting.guess,
      sighting: sighting.handle,
      idCertain: sighting.certain,
      spawnedOn: this.#spawnedOn.get(sighting.guess) ?? runner.spawnedOn,
    };
  }
}

// how badly the sighting fits the remembered runner: ruled out if it couldn't have walked there or is dead
function runnerCost(remembered: RememberedRunner, { from, fromTick }: RunnerSighting, runner: Runner): number {
  const distance = chebyshev(remembered.position, from);
  if (remembered.dead || distance > (fromTick - remembered.seenOn) * WALK + 1) {
    return RULED_OUT;
  }
  const hitpoints = remembered.hitpoints !== null && remembered.hitpoints !== runner.hitpoints ? HITPOINTS_MISS : 0;
  return distance * PER_TILE + hitpoints;
}
