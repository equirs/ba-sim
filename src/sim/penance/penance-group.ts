import type { Game } from "../game";
import { waveStamp } from "../wave/schedule";
import type { PenanceCounts } from "../waves";

/** How the "All of the Penance … have been killed!" message names a group, with the chat color tag it shows in. */
export interface GroupName {
  readonly name: string;
  readonly color: string;
}

/** A wave's penance of one kind, with the spawn cap and the kill count. */
export abstract class PenanceGroup<Npc, Counts extends PenanceCounts> {
  list: Npc[] = [];
  alive = 0;
  killed = 0;
  /** The tick the last one died, or 0 for a wave with none to kill. */
  allDeadTick: number | null;
  protected spawned = 0;

  constructor(
    readonly counts: Counts,
    private readonly named: GroupName,
  ) {
    this.allDeadTick = counts.total === 0 ? 0 : null;
  }

  /** How many have spawned so far, dead ones included. */
  get out(): number {
    return this.spawned;
  }

  /** Returns whether the cap and the wave total allow another spawn. */
  protected hasRoom(): boolean {
    return this.alive < this.counts.cap && this.killed + this.alive < this.counts.total;
  }

  /** Counts a kill, and announces the group's end with the last one. */
  protected countKill(game: Game): void {
    this.killed++;
    game.penanceDied();
    if (this.killed >= this.counts.total && this.allDeadTick === null) {
      this.allDeadTick = game.ticks;
      const { name, color } = this.named;
      game.announceDeaths(
        (shownOn) => `All of the Penance ${color}${name}</col> have been killed! ${color}${waveStamp(shownOn)}</col>`,
      );
    }
  }
}
