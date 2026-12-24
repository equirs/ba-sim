import { plannedSpecRolls } from "../combat/spec-rolls";
import { landsNextTick } from "../commands/interactions";
import { specKillChance, type KillingSpec } from "../combat/spec-odds";
import type { Game } from "../game";
import type { CombatKind } from "../penance/combat-npcs/combat-npc";
import type { AttackStyle } from "../wave/calls";
import { fighterCounts, rangerCounts } from "../waves";
import type { ItemKind, WeaponKind } from "../items/items";
import type { Player } from "../player/player";
import { roleLevel } from "../player/role-level";
import type { Slot } from "../player/scroll-order";
import type { StallName } from "../wave/stalls";
import type { Tile } from "../tile";
import type * as BaSim from "./module/core/api";
import { copyTile } from "./penance-view-builders";
import { canStall } from "./stall-clicks";
import { capeStall } from "../items/stall-items";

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

  get bagEggs(): number {
    return this.#player.eggBag.length;
  }

  get inventory(): (ItemKind | null)[] {
    return [...this.#player.inventory.slots];
  }

  get weapon(): WeaponKind | null {
    return this.#player.equipment.weapon;
  }

  get specEnergy(): number {
    return this.#player.spec.energy;
  }

  get specArmed(): boolean {
    return this.#player.spec.armed;
  }

  get attackReadyOn(): number {
    return this.#player.attackReadyOn;
  }

  get xpDrops(): BaSim.XpDropView[] {
    return this.#game.xpGains
      .filter(({ player }) => player === this.#player)
      .map(({ tick, damage, targets }) => ({
        tick,
        damage,
        target: targets.length === 1 ? { kind: targets[0]!.kind, id: targets[0]!.id } : null,
      }));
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

  styleFor(weapon: WeaponKind | null): number {
    return this.#player.styleFor(weapon);
  }

  specKillChance(weapon: KillingSpec, target: CombatKind, call: AttackStyle, wield: readonly ItemKind[] = []): number {
    const { wave } = this.#game.options;
    const counts = target === "fighter" ? fighterCounts(wave) : rangerCounts(wave);
    const rolls = plannedSpecRolls(this.#player, this.#game.ticks, { weapon, wield, call });
    return specKillChance(weapon, rolls, counts, roleLevel(this.#game.options, "attacker"));
  }
}

export function playerSplats({ health }: Player): BaSim.PlayerHitsplatView[] {
  return health.hits.map(({ amount, tick, style }) => ({ damage: amount, landedOn: tick, poison: style === "poison" }));
}

// a stall sent now is checked as the next tick starts
export function inCombat(game: Game, player: Player): boolean {
  return player.health.inCombat(game.ticks + 1);
}

export function isIdle(player: Player): boolean {
  return player.interaction === null && player.activity === null;
}
