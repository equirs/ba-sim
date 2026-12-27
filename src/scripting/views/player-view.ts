import { landsNextTick } from "../../sim/commands/interactions";
import type { Game } from "../../sim/game";
import type { ItemKind } from "../../sim/items/items";
import type { Player } from "../../sim/player/player";
import type { Slot } from "../../sim/player/scroll-order";
import { EMOTE_BLOCK_TICKS, type StallName } from "../../sim/wave/stalls";
import type { Tile } from "../../sim/tile";
import type * as BaSim from "../../ba-sim/core/api";
import { copyTile } from "./penance-view-builders";
import { canStall } from "../api/stall-clicks";
import { capeStall } from "../../sim/items/stall-items";

export class PlayerView implements BaSim.PlayerView {
  readonly #player: Player;
  readonly #slot: Slot;
  readonly #game: Game;

  constructor(game: Game, player: Player, slot: Slot) {
    this.#game = game;
    this.#player = player;
    this.#slot = slot;
  }

  get hitsplats(): BaSim.PlayerHitsplatView[] {
    return playerSplats(this.#player);
  }

  get hitpoints(): number {
    return this.#player.health.hitpoints;
  }

  get poisoned(): boolean {
    return this.#player.health.poison.active;
  }

  get inCombat(): boolean {
    return inCombat(this.#game, this.#player);
  }

  get slot(): Slot {
    return this.#slot;
  }

  get position(): Tile {
    return copyTile(this.#player.position);
  }

  get destination(): Tile | null {
    const { destination } = this.#player;
    return destination === null ? null : copyTile(destination);
  }

  get idle(): boolean {
    return isIdle(this.#player);
  }

  get landing(): boolean {
    return landsNextTick(this.#game, this.#player);
  }

  get launcherOpen(): boolean {
    return this.#player.launcher !== null;
  }

  get destroyConfirmOpen(): boolean {
    return this.#player.destroyConfirm?.destroysOn === null;
  }

  get interfacesUp(): number {
    const scroller = this.#game.participants.some(({ player, scroller }) => player === this.#player && scroller);
    return scroller ? this.#game.schedule.interfaces.up : 0;
  }

  get inventory(): (ItemKind | null)[] {
    return [...this.#player.inventory.slots];
  }

  count(kind: ItemKind): number {
    return this.#player.inventory.count(kind);
  }

  wears(kind: ItemKind): boolean {
    return this.#player.equipment.wears(kind);
  }

  canStall(name: StallName): boolean {
    return canStall(this.#player, name);
  }

  get capeStall(): StallName | null {
    return capeStall(this.#player);
  }
}

export function playerSplats({ health }: Player): BaSim.PlayerHitsplatView[] {
  return health.hits.map(({ amount, tick, style }) => ({ damage: amount, landedOn: tick, poison: style === "poison" }));
}

// an emote sent now is checked as the next tick starts
export function inCombat(game: Game, player: Player): boolean {
  return player.health.inCombat(game.ticks + 1, EMOTE_BLOCK_TICKS);
}

export function isIdle(player: Player): boolean {
  return player.interaction === null && player.activity === null;
}
