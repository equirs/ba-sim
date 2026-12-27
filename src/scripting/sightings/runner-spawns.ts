import type { Game } from "../../sim/game";
import type { Runner } from "../../sim/penance/runners/runner";
import type { Player } from "../../sim/player/player";
import { inRenderDistance, RENDER_DISTANCE } from "../../sim/player/render-distance";
import { chebyshev } from "../../sim/tile";
import type { PenanceCounts } from "../../sim/waves";
import type { KnownSpawns } from "./npc-sightings";

const KILLED_MESSAGE = /^All of the Penance .*Runners.* have been killed!/;
// a dying runner says "Urghhh!" as its death counts, once it has stood still this long
export const DEATH_STILL_TICKS = 3;

/**
 * What a player knows of the runners' spawns, kills and escapes. A spawn shows when the runner spawn is in view.
 * Otherwise one comes at each spawn check, as the trap usually keeps up, until all are out or while every runner that
 * could live is in view at the cap. A kill shows
 * as a dying runner's "Urghhh!", or as one vanishing well inside render while dying, and an escape as a living one
 * vanishing there. Sightings fill in spawns missed, and the "All of the Penance Runners have been killed!" message
 * settles the kills.
 */
export class RunnerSpawns implements KnownSpawns<Runner> {
  readonly #game: Game;
  readonly #viewer: Player;
  readonly #counts: PenanceCounts;
  readonly #spawnedOn = new Map<number, number>();
  readonly #killed = new Set<Runner>();
  readonly #escaped = new Set<Runner>();
  #lastInView: readonly Runner[] = [];
  #lastCheck: number | null = null;
  #allKilled = false;
  #messagesRead = 0;

  constructor(game: Game, viewer: Player) {
    this.#game = game;
    this.#viewer = viewer;
    this.#counts = game.runners.counts;
  }

  /** Takes in the runners the viewer sees on the tick. The sightings call it once a tick. */
  observe(inView: readonly Runner[]): void {
    const game = this.#game;
    const viewer = this.#viewer;
    this.#observeLosses(inView, viewer);
    const check = game.schedule.lastSpawnCheck;
    if (check !== null && check !== this.#lastCheck) {
      const seen = inRenderDistance(viewer.position, game.layout.runnerSpawn);
      const sawSpawn = inView.some(({ spawnedOn }) => spawnedOn === check);
      if (seen ? sawSpawn : this.#expectsSpawn(inView)) {
        this.#spawn(check);
      }
    }
    this.#lastCheck = check;
    const unread = game.messages.slice(this.#messagesRead);
    this.#messagesRead = game.messages.length;
    this.#allKilled ||= unread.some(
      ({ to, from, text }) => (to === null || to === viewer) && from === undefined && KILLED_MESSAGE.test(text),
    );
  }

  /** Counts spawns the player missed, which sightings show, as if they came at the latest check. */
  fillIn(missed: number): void {
    for (let i = 0; i < missed; i++) {
      this.#spawnedOn.set(this.out + 1, this.#lastCheck ?? 0);
    }
  }

  get out(): number {
    return this.#spawnedOn.size;
  }

  get killed(): number {
    return this.#allKilled ? this.#counts.total : this.#killed.size;
  }

  /** How many are still to spawn, escaped ones included. */
  get toSpawn(): number {
    return this.#allKilled ? 0 : Math.max(0, this.#counts.total - this.#killed.size - this.#alive);
  }

  /** Returns the tick the player takes the runner with the spawn order to have spawned on, or undefined. */
  spawnedOn(id: number): number | undefined {
    return this.#spawnedOn.get(id);
  }

  get #alive(): number {
    return this.out - this.#killed.size - this.#escaped.size;
  }

  // The trap usually keeps up, so one spawns at each check until all are out, unless every runner that could live is in
  // view
  #expectsSpawn(inView: readonly Runner[]): boolean {
    const living = inView.filter(({ dying }) => !dying).length;
    const room = this.#alive < this.#counts.cap || this.#alive > living;
    return room && this.#killed.size + this.#alive < this.#counts.total;
  }

  #observeLosses(inView: readonly Runner[], viewer: Player): void {
    inView
      .filter(({ dying, ticksStandingStill }) => dying && ticksStandingStill >= DEATH_STILL_TICKS)
      .forEach((runner) => this.#killed.add(runner));
    const inside = ({ position }: Runner) => chebyshev(position, viewer.position) < RENDER_DISTANCE - 1;
    for (const runner of this.#lastInView.filter((each) => !inView.includes(each) && inside(each))) {
      (runner.dying ? this.#killed : this.#escaped).add(runner);
    }
    this.#lastInView = inView;
  }

  #spawn(tick: number): void {
    this.#spawnedOn.set(this.out + 1, tick);
  }
}
