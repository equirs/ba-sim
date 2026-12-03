import type { Game } from "../game";
import { waveStamp } from "../schedule";
import { chebyshev } from "../tile";
import type { Trap } from "../trap";
import type { RunnerCounts } from "../waves";
import { Runner } from "./runner";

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

  /** How many have spawned so far, dead ones included. */
  get out(): number {
    return this.spawned;
  }

  constructor(counts: RunnerCounts) {
    this.counts = counts;
    // a wave with no runners has none left to kill
    this.allDeadTick = counts.total === 0 ? 0 : null;
  }

  /** Removes the runners that left the arena, once every NPC has acted. */
  removeDeparted(game: Game): void {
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
    const dyingNotKilled = this.list.filter((runner) => runner.dying && runner.diedOn === null);
    return this.counts.total - this.killed - dyingNotKilled.length;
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

  kill(game: Game, runner: Runner): void {
    this.killed++;
    game.penanceDied();
    if (!runner.deathCounted) {
      this.alive--;
    }
    this.reportBrokenTrap(game, runner);
    if (this.killed >= this.counts.total && this.allDeadTick === null) {
      this.allDeadTick = game.ticks;
      game.announceDeaths(
        (shownOn) =>
          `All of the Penance @mes_hl_blu@Runners</col> have been killed! @mes_hl_blu@${waveStamp(shownOn)}</col>`,
      );
    }
  }

  // the defender hears as the runner takes the trap's last charge, which dead runners only spend once they leave
  private reportBrokenTrap(game: Game, runner: Runner): void {
    for (const [name, trap] of Object.entries(game.traps)) {
      const leaving = this.list.filter(
        (other) => other !== runner && other.trapKill && other.despawnIn !== null && isAtTrap(trap, other),
      );
      if (runner.trapKill && isAtTrap(trap, runner) && trap.charges - leaving.length === 1) {
        game.message(`A Penance Runner broke the trap to the ${name}!`, game.defender);
      }
    }
  }

  // a runner the trap killed breaks a charge of it; an escaped one may spawn again later
  private despawn(game: Game, runner: Runner): void {
    this.list = this.list.filter((r) => r !== runner);
    if (!runner.dying) {
      if (!runner.deathCounted) {
        this.alive--;
      }
      this.escaped++;
      return;
    }
    for (const trap of Object.values(game.traps)) {
      if (runner.trapKill && trap.charges > 0 && isAtTrap(trap, runner)) {
        trap.spendCharge(game.ticks);
      }
    }
  }
}

function isAtTrap(trap: Trap, runner: Runner): boolean {
  return chebyshev(trap.tile, runner.position) <= 1;
}
