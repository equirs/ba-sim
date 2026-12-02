import type { Game } from "../game";
import type { Player } from "../player";
import { waveStamp } from "../schedule";
import type { HealerCounts } from "../waves";
import { Healer } from "./healer";
import { DEATH_ANIMATION_TICKS, deathAnimationTick } from "../npc-death";

/** A food a healer ate, by the healer's spawn order and the call's index. */
export interface HealerFood {
  readonly healer: number;
  readonly tick: number;
  readonly call: number;
}

/** A healer's spray on a player, by the healer's spawn order. */
export interface PlayerSpray {
  readonly healer: number;
  readonly player: Player;
  readonly tick: number;
}

/** The wave's penance healers, with the spawn cap and the kill count. */
export class Healers {
  readonly counts: HealerCounts;
  list: Healer[] = [];
  alive = 0;
  killed = 0;
  /** The tick the last healer died. */
  allDeadTick: number | null = null;
  /** Every food the healers ate, in order. */
  readonly foods: HealerFood[] = [];
  /** Every spray on a player, in order. */
  readonly playerSprays: PlayerSpray[] = [];
  private spawned = 0;
  private readonly deaths = new Map<number, number>();

  /** How many have spawned so far, dead ones included. */
  get out(): number {
    return this.spawned;
  }

  constructor(counts: HealerCounts) {
    this.counts = counts;
    // a wave with no healers has none left to kill
    this.allDeadTick = counts.total === 0 ? 0 : null;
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

  /** Feeds the healer the called food, and logs it under the current call. */
  feed(game: Game, healer: Healer): void {
    healer.eatFood(game.ticks);
    this.foods.push({ healer: healer.id, tick: game.ticks, call: game.callStarts.length - 1 });
  }

  /** Kills the healer, whose death took effect on the tick given (e.g. a tick back for an overkill). */
  kill(game: Game, healer: Healer, diedOn = game.ticks): void {
    healer.diedOn = diedOn;
    healer.animatesOn = deathAnimationTick(diedOn, healer.steppedOn);
    healer.despawnIn = healer.animatesOn + DEATH_ANIMATION_TICKS - game.ticks;
    healer.target = null;
    if (!healer.deathCounted) {
      this.alive--;
    }
    this.killed++;
    game.penanceDied();
    this.deaths.set(healer.id, game.ticks);
    if (this.killed >= this.counts.total && this.allDeadTick === null) {
      this.allDeadTick = game.ticks;
      game.announceDeaths(
        (shownOn) =>
          `All of the Penance @mes_hl_gre@Healers</col> have been killed! @mes_hl_gre@${waveStamp(shownOn)}</col>`,
      );
    }
  }

  /** Returns the tick each healer died on in spawn order, with null for ones still alive or not yet spawned. */
  deathTicks(): (number | null)[] {
    return Array.from({ length: this.counts.total }, (_, i) => this.deaths.get(i + 1) ?? null);
  }

  /** Returns the healer that spawned with the id, unless it has died. */
  living(id: number): Healer | undefined {
    return this.list.find((healer) => healer.id === id && !healer.dying);
  }
}
