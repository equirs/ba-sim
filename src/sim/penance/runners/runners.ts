import { at, record } from "../../log/wave-log";
import type { Game } from "../../game";
import { chebyshev } from "../../tile";
import { TRAP_CHARGES, LEVEL_1_HUNT_RANGE, RUNNER_HUNT_RANGE } from "../../../ba-sim/mechanics";
import type { Trap } from "../../wave/trap";
import type { PenanceCounts } from "../../waves";
import { PenanceGroup } from "../penance-group";
import { Runner } from "./runner";

/** The wave's runners, with the spawn cap and the kill and escape counts. */
export class Runners extends PenanceGroup<Runner, PenanceCounts> {
  escaped = 0;
  // every runner that entered the arena, including ones that have left
  private readonly everyRunner: Runner[] = [];

  constructor(counts: PenanceCounts) {
    super(counts, { name: "Runners", color: "@mes_hl_blu@" });
  }

  /** Removes the runners that left the arena, once every NPC has acted. */
  removeDeparted(game: Game): void {
    for (const runner of this.list.filter((r) => r.despawnIn === 0)) {
      this.despawn(game, runner);
    }
  }

  /** Spawns a runner if the cap and the wave total allow it. */
  spawnIfRoom(game: Game): void {
    if (!this.hasRoom()) {
      return;
    }
    const huntRange = game.options.defenderLevel >= 2 ? RUNNER_HUNT_RANGE : LEVEL_1_HUNT_RANGE;
    const forced = game.options.runnerMovements[this.spawned] ?? "";
    this.spawned++;
    const runner = new Runner(this.spawned, game.layout.runnerSpawn, huntRange, forced);
    runner.index = game.npcIndices.next();
    runner.spawnedOn = game.ticks;
    record(game, runner, `spawns at ${at(runner.position)}`, "life");
    game.zoneEntries.update([runner], game.ticks);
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
    if (!runner.deathCounted) {
      this.alive--;
    }
    this.reportBrokenTrap(game, runner);
    this.countKill(game);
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
    record(game, runner, "despawns", "life");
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
        record(game, trap.name, `has ${trap.charges} of ${TRAP_CHARGES} charges left`, "item");
      }
    }
  }
}

function isAtTrap(trap: Trap, runner: Runner): boolean {
  return chebyshev(trap.tile, runner.position) <= 1;
}
