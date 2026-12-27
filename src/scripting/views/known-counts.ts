import type { CombatKind } from "../../sim/penance/combat-npcs/combat-npc";
import type { CombatNpcView } from "../../ba-sim/core/api";
import type { CombatCounts } from "../../sim/waves";
import type { Game } from "../../sim/game";
import type { Player } from "../../sim/player/player";
import { RENDER_DISTANCE } from "../../sim/player/render-distance";
import { chebyshev, type Tile } from "../../sim/tile";

interface SeenNpc {
  readonly id: number;
  readonly sighting: number;
  readonly deadOn: number | null;
  readonly dying: boolean;
  readonly position: Tile;
}

/**
 * What a player knows of a fighter or ranger group. Spawns follow the spawn checks: one comes at each check while fewer
 * than the cap are alive, as far as the player knows, and sightings fill in any they missed. Deaths are the ones seen,
 * until the group's "All of the Penance … have been killed!" message settles both.
 */
export class KnownCombatGroup {
  readonly #counts: CombatCounts;
  readonly #killedMessage: RegExp;
  #spawned = 0;
  // the tick each death seen counts on, by sighting
  readonly #deaths = new Map<number, number>();
  #lastInView: readonly SeenNpc[] = [];
  #lastCheck: number | null = null;
  #allKilled = false;
  #messagesRead = 0;

  /** Takes the group's counts and its name in the kill message, e.g. "Fighters". */
  constructor(counts: CombatCounts, name: string) {
    this.#counts = counts;
    this.#killedMessage = new RegExp(`^All of the Penance .*${name}.* have been killed!`);
  }

  /** Takes in the group's npcs in view and the game messages the viewer sees. The game calls it once a tick. */
  observe(inView: readonly SeenNpc[], game: Game, viewer: Player): void {
    this.#observeDeaths(inView, game.ticks, viewer.position);
    const check = game.schedule.lastSpawnCheck;
    if (check !== null && check !== this.#lastCheck && this.#alive(check) < this.#counts.cap) {
      this.#spawned = Math.min(this.#counts.total, this.#spawned + 1);
    }
    this.#lastCheck = check;
    this.#spawned = Math.max(this.#spawned, ...inView.map(({ id }) => id));
    const unread = game.messages.slice(this.#messagesRead);
    this.#messagesRead = game.messages.length;
    this.#allKilled ||= unread.some(({ to, text }) => (to === null || to === viewer) && this.#killedMessage.test(text));
  }

  get toSpawn(): number {
    return this.#allKilled ? 0 : this.#counts.total - this.#spawned;
  }

  /** How many are still to kill on the tick, counting ones not spawned yet and dying ones. */
  left(tick: number): number {
    return this.#allKilled ? 0 : this.#counts.total - this.#deadBy(tick);
  }

  #observeDeaths(inView: readonly SeenNpc[], tick: number, viewer: Tile): void {
    for (const { sighting, dying, deadOn } of inView) {
      if (dying) {
        this.#deaths.set(sighting, deadOn ?? Infinity);
      }
    }
    // one gone from well inside render died, e.g. from overkill
    const gone = this.#lastInView.filter(
      (npc) =>
        !inView.some(({ sighting }) => sighting === npc.sighting) &&
        chebyshev(npc.position, viewer) < RENDER_DISTANCE - 1,
    );
    gone.forEach(({ sighting }) => this.#deaths.set(sighting, Math.min(this.#deaths.get(sighting) ?? tick, tick)));
    this.#lastInView = inView;
  }

  #deadBy(tick: number): number {
    return [...this.#deaths.values()].filter((on) => on <= tick).length;
  }

  #alive(tick: number): number {
    return this.#spawned - this.#deadBy(tick);
  }
}

/** What a player knows of the fighters and rangers together. */
export class KnownCombat {
  readonly #groups: Record<CombatKind, KnownCombatGroup>;

  constructor(game: Game) {
    const known = (kind: CombatKind, name: string) => new KnownCombatGroup(game.combat[kind].counts, name);
    this.#groups = { fighter: known("fighter", "Fighters"), ranger: known("ranger", "Rangers") };
  }

  /** Takes in the fighters and rangers in view. The game calls it once a tick. */
  observe(inView: readonly CombatNpcView[], game: Game, viewer: Player): void {
    for (const kind of ["fighter", "ranger"] as const) {
      this.#groups[kind].observe(
        inView.filter((npc) => npc.kind === kind),
        game,
        viewer,
      );
    }
  }

  get toSpawn(): number {
    return this.#groups.fighter.toSpawn + this.#groups.ranger.toSpawn;
  }

  left(tick: number): number {
    return this.#groups.fighter.left(tick) + this.#groups.ranger.left(tick);
  }
}
