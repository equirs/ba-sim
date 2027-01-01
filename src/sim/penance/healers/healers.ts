import { itemName } from "../../log/target-label";
import { at, record, recordHits } from "../../log/wave-log";
import type { Game } from "../../game";
import type { Player } from "../../player/player";
import type { HealerCounts } from "../../waves";
import { Healer } from "./healer";
import { DEATH_ANIMATION_TICKS, deathAnimationTick } from "../npc-death";
import { PenanceGroup } from "../penance-group";
import { checkPoison, type PoisonCheck } from "../../wave/food-calls";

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
export class Healers extends PenanceGroup<Healer, HealerCounts> {
  /** Every food the healers ate, in order. */
  readonly foods: HealerFood[] = [];
  /** Every spray on a player, in order. */
  readonly playerSprays: PlayerSpray[] = [];
  private readonly deaths = new Map<number, number>();

  constructor(counts: HealerCounts) {
    super(counts, { name: "Healers", color: "@mes_hl_gre@" });
  }

  /** Removes the healers whose death has finished, once every NPC has acted. */
  removeDeparted(game: Game): void {
    this.list.filter(({ despawnIn }) => despawnIn === 0).forEach((healer) => record(game, healer, "despawns", "life"));
    this.list = this.list.filter((healer) => healer.despawnIn !== 0);
  }

  /** Spawns a healer if the cap and the wave total allow it. */
  spawnIfRoom(game: Game): void {
    if (!this.hasRoom()) {
      return;
    }
    this.spawned++;
    const healer = new Healer(this.spawned, game.layout.healerSpawn, this.counts.hitpoints, game.ticks);
    healer.index = game.npcIndices.next();
    game.zoneEntries.update([healer], game.ticks);
    this.list.push(healer);
    record(game, healer, `spawns at ${at(healer.position)}`, "life");
    this.alive++;
  }

  /** Feeds the healer the called food, and logs it under the call it was checked against. */
  feed(game: Game, healer: Healer, { call, callIndex }: PoisonCheck = checkPoison(game)): void {
    record(game, healer, `eats ${itemName(call)}`, "item");
    healer.eatFood(game.ticks);
    recordHits(game, healer);
    this.foods.push({ healer: healer.id, tick: game.ticks, call: callIndex });
  }

  /** Kills the healer, whose death took effect on the tick given (e.g. a tick back for an overkill). */
  kill(game: Game, healer: Healer, diedOn = game.ticks): void {
    healer.diedOn = diedOn;
    record(game, healer, "dies", "life");
    healer.animatesOn = deathAnimationTick(diedOn, healer.steppedOn);
    healer.despawnIn = healer.animatesOn + DEATH_ANIMATION_TICKS - game.ticks;
    healer.target = null;
    if (!healer.deathCounted) {
      this.alive--;
    }
    this.deaths.set(healer.id, game.ticks);
    this.countKill(game);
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
