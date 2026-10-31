import type { Game } from "../game";
import { chebyshev } from "../tile";
import { runnerCounts, type RunnerCounts } from "../waves";
import { Runner } from "./runner";
import { tickRunner } from "./runner-ai";

/** The wave's runners, with the spawn cap and the kill and escape counts. */
export class Runners {
  readonly counts: RunnerCounts;
  list: Runner[] = [];
  alive = 0;
  killed = 0;
  escaped = 0;
  /** The tick the last runner died, once the defender's part of the wave is done. */
  allDeadTick: number | null = null;
  private spawned = 0;
  // every runner that entered the arena, including ones that have left
  private readonly everyRunner: Runner[] = [];

  constructor(wave: number) {
    this.counts = runnerCounts(wave);
  }

  /** Ticks each runner in spawn order, then removes the ones that left the arena. */
  tickAll(game: Game): void {
    for (const runner of this.list) {
      tickRunner(game, runner);
    }
    for (const runner of this.list.filter((r) => r.despawnIn === 0)) {
      this.despawn(game, runner);
    }
  }

  /** Spawns a runner if the cap and the wave total allow it. */
  spawnIfRoom(game: Game): void {
    if (this.alive >= this.counts.cap || this.killed + this.alive >= this.counts.total) {
      return;
    }
    const sniffDistance = game.options.defenderLevel >= 2 ? 5 : 4;
    const forced = game.options.runnerMovements[this.spawned] ?? "";
    this.spawned++;
    const runner = new Runner(this.spawned, game.layout.runnerSpawn, sniffDistance, forced);
    runner.spawnedOn = game.ticks;
    this.add(runner);
  }

  /** Adds a runner, e.g. one a test placed by hand. */
  add(runner: Runner): void {
    this.list.push(runner);
    this.everyRunner.push(runner);
    this.alive++;
  }

  /** Returns how many runners are still to kill, counting ones not spawned yet but not ones dying. */
  get left(): number {
    return this.counts.total - this.killed - this.list.filter((runner) => runner.dying).length;
  }

  /** Returns the runner that spawned with the id, from 1, even after it has left the arena. */
  byId(id: number): Runner | undefined {
    return this.everyRunner.find((runner) => runner.id === id);
  }

  /** Returns the tick each runner died on in spawn order, with null for ones that escaped or live. */
  deathTicks(): (number | null)[] {
    return this.everyRunner.map((runner) => runner.diedOn);
  }

  spawnTicks(): number[] {
    return this.everyRunner.map((runner) => runner.spawnedOn);
  }

  /** Returns each runner's free movements in spawn order, as letters like the forced movements option takes. */
  freeMovements(): string[] {
    return this.everyRunner.map((runner) => runner.freeMovements.map((direction) => direction.charAt(0)).join(""));
  }

  /** Returns the ids of runners that ran out of forced movements and rolled one. */
  rolledRunners(): number[] {
    return this.everyRunner.filter((runner) => runner.rolledFreely).map((runner) => runner.id);
  }

  kill(game: Game): void {
    this.killed++;
    this.alive--;
    if (this.killed >= this.counts.total && this.allDeadTick === null) {
      this.allDeadTick = game.ticks;
    }
  }

  // a dead runner breaks a charge of the trap it died at; an escaped one may spawn again later
  private despawn(game: Game, runner: Runner): void {
    this.list = this.list.filter((r) => r !== runner);
    if (!runner.dying) {
      this.alive--;
      this.escaped++;
      return;
    }
    for (const trap of Object.values(game.traps)) {
      if (trap.charges > 0 && chebyshev(trap.tile, runner.position) <= 1) {
        trap.charges--;
      }
    }
  }
}
