import { chebyshev, type Tile } from "../../tile";
import { cheapestAssignment, RULED_OUT } from "./assignment";

// runners, fighters and rangers walk a tile a tick
const WALK = 1;
// what a pairing costs a tile away from where the NPC was last seen, so the nearer one wins an even pairing
const PER_TILE = 0.05;
// what a pairing costs when the hitpoints differ from those remembered, as hits and sprays change them out of view
const HITPOINTS_MISS = 1;
// what pairing with an NPC the kill count says likely died out of view costs
const LIKELY_DEAD = 10;

/** What sightings read of an NPC. */
export interface SightedNpc {
  readonly id: number;
  readonly spawnedOn: number;
  readonly position: Tile;
  readonly hitpoints: number;
  readonly dying: boolean;
}

/** The fields a view of a sighted NPC gets from who the player takes it to be. */
export interface SightedView {
  readonly id: number;
  readonly sighting: number;
  readonly idCertain: boolean;
  readonly spawnedOn: number;
}

/** What the player knows of a kind's spawns and kills from what they see, e.g. {@link RunnerSpawns}. */
export interface KnownSpawns<N> {
  /** Takes in the NPCs in view on the tick, before the sightings read the counts. */
  observe(inView: readonly N[]): void;
  readonly out: number;
  readonly killed: number;
  spawnedOn(id: number): number | undefined;
  /** Counts spawns the player missed, which sightings show. */
  fillIn(missed: number): void;
}

/**
 * One kind of NPC as the game has it: those alive, those the player sees, and how the player's script sees one. Without
 * `spawns`, the sightings read the true spawns and kill count.
 */
export interface SightedKind<N extends SightedNpc, V extends SightedView> {
  readonly alive: () => readonly N[];
  readonly inView: (alive: readonly N[]) => readonly N[];
  readonly spawnTile: Tile;
  readonly killed: () => number;
  readonly view: (npc: N) => V;
  readonly spawns?: KnownSpawns<N>;
}

interface Sighting {
  readonly handle: number;
  /** The spawn order the player takes it to have, or 0 before any fits. */
  guess: number;
  certain: boolean;
  readonly from: Tile;
  readonly fromTick: number;
}

interface Remembered {
  readonly position: Tile;
  readonly seenOn: number;
  readonly hitpoints: number | null;
  readonly dead: boolean;
}

/**
 * One player's view of a kind of NPC, as they could tell them apart: one stays known while it stays in view, and once
 * back in view it gets the spawn order that best fits where it could have walked since it was last seen and its
 * hitpoints.
 */
export class NpcSightings<N extends SightedNpc, V extends SightedView> {
  readonly #kind: SightedKind<N, V>;
  readonly #tick: () => number;
  #handles = 0;
  readonly #sightings = new Map<N, Sighting>();
  readonly #memory = new Map<number, Remembered>();
  readonly #spawnedOn = new Map<number, number>();
  #views: { readonly tick: number; readonly list: readonly V[] } | null = null;

  constructor(kind: SightedKind<N, V>, tick: () => number) {
    this.#kind = kind;
    this.#tick = tick;
  }

  /** Takes in what the player sees this tick. The game calls it once a tick, before the scripts read. */
  observe(): void {
    const tick = this.#tick();
    const alive = this.#kind.alive();
    const { spawns } = this.#kind;
    if (spawns === undefined) {
      alive.forEach(({ id, spawnedOn }) => this.#spawnedOn.set(id, spawnedOn));
    }
    const seen = this.#kind.inView(alive);
    spawns?.observe(seen);
    const inView = new Set(seen);
    for (const [npc, sighting] of this.#sightings) {
      if (!inView.has(npc)) {
        this.#remember(npc, sighting);
        this.#sightings.delete(npc);
      }
    }
    for (const npc of inView) {
      if (!this.#sightings.has(npc)) {
        // an NPC seen spawning is known
        const spawning = tick - npc.spawnedOn <= 1;
        const guess = spawning ? this.#newestId(npc) : 0;
        const handle = ++this.#handles;
        this.#sightings.set(npc, { handle, guess, certain: spawning, from: npc.position, fromTick: tick });
      }
    }
    this.#assign();
    this.#sightings.forEach((sighting, npc) => sighting.certain && this.#remember(npc, sighting));
  }

  /** Returns the NPCs in view as the player takes them to be, by the spawn order guessed. */
  get views(): readonly V[] {
    const tick = this.#tick();
    if (this.#views?.tick !== tick) {
      const list = [...this.#sightings].map(([npc, sighting]) => this.#view(npc, sighting));
      this.#views = { tick, list: Object.freeze(list.sort((a, b) => a.id - b.id)) };
    }
    return this.#views.list;
  }

  /** Returns the true spawn order of the NPC in view the player takes to have the guessed one, or null. */
  trueId(guess: number): number | null {
    const found = [...this.#sightings].find(([, sighting]) => sighting.guess === guess);
    return found === undefined ? null : found[0].id;
  }

  /** Returns the spawn order the player takes the NPC with the true one to have, or 0 if it's out of view. */
  guessOf(trueId: number): number {
    const found = [...this.#sightings].find(([npc]) => npc.id === trueId);
    return found === undefined ? 0 : found[1].guess;
  }

  // the spawn order of a fresh spawn, counting it as missed unless the newest counted spawn came on its tick
  #newestId(npc: N): number {
    const { spawns } = this.#kind;
    if (spawns === undefined) {
      return npc.id;
    }
    const held = [...this.#sightings.values()].some(({ guess }) => guess === spawns.out);
    if (held || spawns.spawnedOn(spawns.out) !== npc.spawnedOn) {
      spawns.fillIn(1);
    }
    return spawns.out;
  }

  #spawnedOnOf(id: number): number | undefined {
    return this.#kind.spawns === undefined ? this.#spawnedOn.get(id) : this.#kind.spawns.spawnedOn(id);
  }

  #ids(): number[] {
    const { spawns } = this.#kind;
    const ids =
      spawns === undefined ? [...this.#spawnedOn.keys()] : Array.from({ length: spawns.out }, (_, i) => i + 1);
    return ids.sort((a, b) => a - b);
  }

  #remember(npc: N, sighting: Sighting): void {
    if (sighting.guess !== 0) {
      const { position, hitpoints, dying } = npc;
      this.#memory.set(sighting.guess, { position, seenOn: this.#tick(), hitpoints, dead: dying });
    }
  }

  // what the player remembers of the spawn order, or an NPC fresh from the spawn for one never seen
  #remembered(id: number): Remembered {
    const fresh = { position: this.#kind.spawnTile, hitpoints: null, dead: false };
    return this.#memory.get(id) ?? { ...fresh, seenOn: this.#spawnedOnOf(id) ?? 0 };
  }

  // gives each sighting not yet known the spawn order that fits the sightings best, from those no known one holds
  #assign(): void {
    const sightings = [...this.#sightings].filter(([, { certain }]) => !certain);
    if (sightings.length === 0) {
      return;
    }
    const held = new Set([...this.#sightings.values()].filter(({ certain }) => certain).map(({ guess }) => guess));
    let { ids, costs } = this.#costs(sightings, held);
    // a sighting that fits no spawn order left is a spawn the player missed
    const unfit = costs.filter((row) => row.every((cost) => cost >= RULED_OUT)).length;
    if (unfit > 0 && this.#kind.spawns !== undefined) {
      this.#kind.spawns.fillIn(unfit);
      ({ ids, costs } = this.#costs(sightings, held));
    }
    const picks = cheapestAssignment(costs);
    sightings.forEach(([, sighting], row) => {
      sighting.guess = ids[picks[row]!] ?? 0;
      sighting.certain = costs[row]!.filter((cost) => cost < RULED_OUT).length === 1 && sighting.guess !== 0;
    });
  }

  // the free spawn orders, and the cost of pairing each sighting with each
  #costs(sightings: readonly [N, Sighting][], held: ReadonlySet<number>): { ids: number[]; costs: number[][] } {
    const ids = this.#ids().filter((id) => !held.has(id));
    const deaths = this.#unseenDeaths(ids);
    const costs = sightings.map(([npc, sighting]) =>
      ids.map((id) => npcCost(this.#remembered(id), sighting, npc) + (deaths.has(id) ? LIKELY_DEAD : 0)),
    );
    return { ids, costs };
  }

  // the oldest NPCs not seen dead, for the deaths the kill count shows but the player didn't see
  #unseenDeaths(ids: readonly number[]): Set<number> {
    const seenDead = [...this.#memory.values()].filter(({ dead }) => dead).length;
    const unseen = (this.#kind.spawns?.killed ?? this.#kind.killed()) - seenDead;
    return new Set(ids.filter((id) => !this.#remembered(id).dead).slice(0, Math.max(0, unseen)));
  }

  #view(npc: N, sighting: Sighting): V {
    return {
      ...this.#kind.view(npc),
      id: sighting.guess,
      sighting: sighting.handle,
      idCertain: sighting.certain,
      spawnedOn: this.#spawnedOnOf(sighting.guess) ?? sighting.fromTick,
    };
  }
}

// how badly the sighting fits the remembered NPC: ruled out if it couldn't have walked there or is dead
function npcCost(remembered: Remembered, { from, fromTick }: Sighting, npc: SightedNpc): number {
  const distance = chebyshev(remembered.position, from);
  if (remembered.dead || distance > (fromTick - remembered.seenOn) * WALK + 1) {
    return RULED_OUT;
  }
  const hitpoints = remembered.hitpoints !== null && remembered.hitpoints !== npc.hitpoints ? HITPOINTS_MISS : 0;
  return distance * PER_TILE + hitpoints;
}
