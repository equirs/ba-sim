import { FIGHTER_SPAWN, RANGER_SPAWN } from "../arena-layout";
import type { Game } from "../game";
import { waveStamp } from "../schedule";
import type { Tile } from "../tile";
import { fighterCounts, rangerCounts, type CombatCounts } from "../waves";
import { CombatNpc, type CombatKind } from "./combat-npc";
import { deathAnimationTick } from "../npc-death";

// fighters and rangers start their death animations as healers do, since their moves aren't logged yet
const NAMES: Record<CombatKind, string> = { fighter: "Fighters", ranger: "Rangers" };

/** The wave's fighters or rangers, with the spawn cap and the kill count. */
export class CombatNpcs {
  list: CombatNpc[] = [];
  alive = 0;
  killed = 0;
  /** The tick the last npc counted as dead. */
  allDeadTick: number | null;
  private spawned = 0;

  /** Returns how many npcs are still to spawn. */
  get unspawned(): number {
    return this.counts.total - this.spawned;
  }

  constructor(
    readonly kind: CombatKind,
    readonly counts: CombatCounts,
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
          defence: this.counts.defence,
          tick: game.ticks,
        }),
      );
      this.alive++;
    }
  }

  /**
   * Stops the npc, whose hitpoints ran out on the tick, and times its death animation. It still counts as alive until
   * the animation has played a while.
   */
  kill(npc: CombatNpc, tick: number): void {
    npc.diedOn = tick;
    npc.animatesOn = deathAnimationTick(tick, npc.steppedOn);
    npc.target = null;
  }

  /** Finishes the deaths due this tick, which drop eggs and remove the npcs. */
  tickDeaths(game: Game): void {
    const finished = (npc: CombatNpc) => npc.deadOn !== null && game.ticks >= npc.deadOn;
    for (const npc of this.list.filter(finished)) {
      this.markDead(game);
      game.eggDrops.drop(game, npc.position);
    }
    this.list = this.list.filter((npc) => !finished(npc));
  }

  /**
   * Returns the npc that spawned with the id, unless it is dying or out of hitpoints. Players can't attack one whose
   * death hasn't taken effect yet (logs 2026-11-29: no attack on the kill tick or the next).
   */
  living(id: number): CombatNpc | undefined {
    return this.list.find((npc) => npc.id === id && !npc.dying && npc.hitpoints > 0);
  }

  private markDead(game: Game): void {
    this.alive--;
    this.killed++;
    game.penanceDied();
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
  const counts = (all: CombatCounts) => (spawn ? all : { ...all, cap: 0, total: 0 });
  return {
    fighter: new CombatNpcs("fighter", counts(fighterCounts(wave)), FIGHTER_SPAWN),
    ranger: new CombatNpcs("ranger", counts(rangerCounts(wave)), RANGER_SPAWN),
  };
}
