import { FIGHTER_SPAWN, RANGER_SPAWN } from "../arena-layout";
import type { Game } from "../game";
import { waveStamp } from "../schedule";
import type { Tile } from "../tile";
import { fighterCounts, rangerCounts, type HealerCounts } from "../waves";
import { CombatNpc, type CombatKind } from "./combat-npc";

// ticks from the death animation's start until the npc counts as dead, which is when its eggs drop (31 of 36 logged drops)
const DEAD_AFTER_TICKS = 3;
const DESPAWN_TICKS: Record<CombatKind, number> = { fighter: 5, ranger: 3 };
const NAMES: Record<CombatKind, string> = { fighter: "Fighters", ranger: "Rangers" };

/** The wave's fighters or rangers, with the spawn cap and the kill count. */
export class CombatNpcs {
  list: CombatNpc[] = [];
  alive = 0;
  killed = 0;
  /** The tick the last npc counted as dead. */
  allDeadTick: number | null;
  private spawned = 0;

  constructor(
    readonly kind: CombatKind,
    readonly counts: HealerCounts,
    private readonly spawnTile: Tile,
  ) {
    // a wave with none has none left to kill
    this.allDeadTick = counts.total === 0 ? 0 : null;
  }

  /** Spawns an npc if the cap and the wave total allow it. */
  spawnIfRoom(game: Game): void {
    if (this.alive < this.counts.cap && this.killed + this.alive < this.counts.total) {
      this.spawned++;
      this.list.push(
        new CombatNpc(this.kind, this.spawned, {
          tile: this.spawnTile,
          hitpoints: this.counts.hitpoints,
          tick: game.ticks,
        }),
      );
      this.alive++;
    }
  }

  /** Starts the npc's death animation. It still counts as alive until the animation ends. */
  kill(game: Game, npc: CombatNpc): void {
    npc.diedOn = game.ticks;
    npc.target = null;
  }

  /** Finishes the deaths due this tick, and removes npcs whose death has finished. */
  tickDeaths(game: Game): void {
    for (const npc of this.list) {
      if (npc.diedOn !== null && game.ticks === npc.diedOn + DEAD_AFTER_TICKS) {
        this.markDead(game);
        game.eggDrops.drop(game, npc.position);
      }
    }
    const despawn = DESPAWN_TICKS[this.kind];
    this.list = this.list.filter(({ diedOn }) => diedOn === null || game.ticks < diedOn + despawn);
  }

  /** Returns the npc that spawned with the id, unless it is dying. */
  living(id: number): CombatNpc | undefined {
    return this.list.find((npc) => npc.id === id && !npc.dying);
  }

  private markDead(game: Game): void {
    this.alive--;
    this.killed++;
    if (this.killed >= this.counts.total) {
      this.allDeadTick = game.ticks;
      const name = NAMES[this.kind];
      game.announceDeaths(
        (shownOn) =>
          `All of the Penance @mes_hl_red@${name}</col> have been killed! @mes_hl_red@${waveStamp(shownOn)}</col>`,
      );
    }
  }
}

/** Returns the wave's fighters and rangers, or none when they are switched off. */
export function combatGroups(wave: number, spawn: boolean): Record<CombatKind, CombatNpcs> {
  const counts = (all: HealerCounts) => (spawn ? all : { ...all, cap: 0, total: 0 });
  return {
    fighter: new CombatNpcs("fighter", counts(fighterCounts(wave)), FIGHTER_SPAWN),
    ranger: new CombatNpcs("ranger", counts(rangerCounts(wave)), RANGER_SPAWN),
  };
}
