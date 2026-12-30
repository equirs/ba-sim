import { at, record } from "../../log/wave-log";
import { FIGHTER_SPAWN, RANGER_SPAWN } from "../../arena-layout";
import type { Game } from "../../game";
import type { Tile } from "../../tile";
import { fighterCounts, rangerCounts, type CombatCounts } from "../../waves";
import { CombatNpc, type CombatKind } from "./combat-npc";
import { deathAnimationTick } from "../npc-death";
import { PenanceGroup } from "../penance-group";

// fighters and rangers start their death animations as healers do, which is unconfirmed
const NAMES: Record<CombatKind, string> = { fighter: "Fighters", ranger: "Rangers" };

/** The wave's fighters or rangers, with the spawn cap and the kill count. */
export class CombatNpcs extends PenanceGroup<CombatNpc, CombatCounts> {
  /** Returns how many npcs are still to spawn. */
  get unspawned(): number {
    return this.counts.total - this.spawned;
  }

  /** Returns how many npcs are still to kill, counting ones not spawned yet but not ones dying. */
  get left(): number {
    return this.counts.total - this.killed - this.list.filter(({ dying }) => dying).length;
  }

  constructor(
    readonly kind: CombatKind,
    counts: CombatCounts,
    readonly spawnTile: Tile,
  ) {
    super(counts, { name: NAMES[kind], color: "@mes_hl_red@" });
  }

  /** Spawns an npc if the cap and the wave total allow it. */
  spawnIfRoom(game: Game): void {
    if (this.hasRoom()) {
      this.spawned++;
      const npc = new CombatNpc(this.kind, this.spawned, {
        tile: this.spawnTile,
        hitpoints: this.counts.hitpoints,
        defence: this.counts.defence,
        tick: game.ticks,
      });
      this.list.push(npc);
      game.zoneEntries.update([npc], game.ticks);
      record(game, npc, `spawns at ${at(npc.position)}`, "life");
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
      record(game, npc, "despawns", "life");
      this.markDead(game);
      game.eggDrops.drop(game, npc.position);
    }
    this.list = this.list.filter((npc) => !finished(npc));
  }

  /**
   * Returns the npc that spawned with the id, unless it is dying or out of hitpoints. Players can't attack one whose
   * death hasn't taken effect yet (no attack on the kill tick or the next).
   */
  living(id: number): CombatNpc | undefined {
    return this.list.find((npc) => npc.id === id && !npc.dying && npc.hitpoints > 0);
  }

  private markDead(game: Game): void {
    this.alive--;
    this.countKill(game);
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
