import type { Game } from "../game";
import { waveStamp } from "../schedule";
import { healerCounts, type HealerCounts } from "../waves";
import { Healer } from "./healer";
import { DESPAWN_TICKS } from "./healer-ai";

/** The wave's penance healers, with the spawn cap and the kill count. */
export class Healers {
  readonly counts: HealerCounts;
  list: Healer[] = [];
  alive = 0;
  killed = 0;
  private spawned = 0;

  constructor(wave: number) {
    this.counts = healerCounts(wave);
  }

  /** Removes the healers whose death has finished, once every NPC has acted. */
  removeDeparted(): void {
    this.list = this.list.filter((healer) => healer.despawnIn !== 0);
  }

  /** Spawns a healer if the cap and the wave total allow it. */
  spawnIfRoom(game: Game): void {
    if (this.alive >= this.counts.cap || this.killed + this.alive >= this.counts.total) {
      return;
    }
    this.spawned++;
    this.list.push(new Healer(this.spawned, game.layout.healerSpawn, this.counts.hitpoints, game.ticks));
    this.alive++;
  }

  kill(game: Game, healer: Healer): void {
    healer.diedOn = game.ticks;
    healer.despawnIn = DESPAWN_TICKS;
    healer.target = null;
    this.alive--;
    this.killed++;
    if (this.killed >= this.counts.total) {
      game.announce(
        `All of the Penance @mes_hl_gre@Healers</col> have been killed! @mes_hl_gre@${waveStamp(game.ticks)}</col>`,
      );
    }
  }

  /** Returns the healer that spawned with the id, unless it has died. */
  living(id: number): Healer | undefined {
    return this.list.find((healer) => healer.id === id && !healer.dying);
  }
}
