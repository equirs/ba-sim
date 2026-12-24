import type { AttackStyle, KillingSpec, Slot, Tile } from "./game-terms";
import type { PlayerHitsplatView, XpDropView } from "./game-view";
import type { ItemKind, StallName, WeaponKind } from "./items";
import type { CombatKind } from "./npc-views";

/**
 * What a script sees of its own player.
 *
 * @category What a player sees
 */
export interface PlayerView {
  /** @category Movement */
  readonly slot: Slot;
  /**
   * The eggs in a collector's collection bag.
   *
   * @category Inventory
   */
  readonly bagEggs: number;
  /**
   * The true tile.
   *
   * @category Movement
   */
  readonly position: Tile;
  /**
   * The end of the current path, if any.
   *
   * @category Movement
   */
  readonly destination: Tile | null;
  /**
   * Whether the player has an egg launcher's menu open.
   *
   * @category Stalls and interfaces
   */
  readonly launcherOpen: boolean;
  /**
   * Whether the player has a destroy confirm open.
   *
   * @category Stalls and interfaces
   */
  readonly destroyConfirmOpen: boolean;
  /**
   * How many interfaces the scroller has up, open and queued, which take a close each (e.g. Escape) to clear. Always 0
   * for the other players.
   *
   * @category Stalls and interfaces
   */
  readonly interfacesUp: number;
  /**
   * Whether the player is neither walking to operate something nor busy with an activity, e.g. a repair.
   *
   * @category Movement
   */
  readonly idle: boolean;
  /**
   * Whether the clicked action lands on the next tick, e.g. a stock on arrival or food beside a healer. A walk or action
   * sent now is lost, so wait a tick first.
   *
   * @category Movement
   */
  readonly landing: boolean;
  /**
   * The inventory's 28 slots, empty ones null.
   *
   * @category Inventory
   */
  readonly inventory: (ItemKind | null)[];
  /**
   * The worn weapon, if any.
   *
   * @category Fighting
   */
  readonly weapon: WeaponKind | null;
  /**
   * The special attack energy, in percent.
   *
   * @category Fighting
   */
  readonly specEnergy: number;
  /**
   * Whether the spec bar is lit, so the next attack specs.
   *
   * @category Fighting
   */
  readonly specArmed: boolean;
  /**
   * The first tick the next attack can start on, 0 before any attack.
   *
   * @category Fighting
   */
  readonly attackReadyOn: number;
  /**
   * The splats the player took, oldest first, e.g. the recoil of a wrong-style attack.
   *
   * @category Health
   */
  readonly hitsplats: readonly PlayerHitsplatView[];
  /** @category Health */
  readonly hitpoints: number;
  /**
   * Whether a penance healer's poison is still hitting the player.
   *
   * @category Health
   */
  readonly poisoned: boolean;
  /**
   * Whether combat refuses a skillcape emote, the Uri transform, the commorb or a pet rock stall sent now. It does for
   * 8 ticks after a fighter's or ranger's hit or a wrong-style recoil, unless a penance died since.
   *
   * @example
   * ```ts
   * yield* d.waitUntil(() => !d.me.inCombat);
   * yield* d.stall("strength-cape");
   * ```
   *
   * @category Health
   */
  readonly inCombat: boolean;
  /**
   * The player's XP drops, oldest first. A drop equal to the target's hitpoints means the hit kills it.
   *
   * @category Fighting
   */
  readonly xpDrops: readonly XpDropView[];
  /**
   * @example
   * ```ts
   * if (d.me.count(yield* d.hearCall()) < 2) {
   *   yield* d.stock();
   * }
   * ```
   *
   * @category Inventory
   */
  count(kind: ItemKind): number;
  /**
   * Returns whether the player wears the item.
   *
   * @category Fighting
   */
  wears(kind: ItemKind): boolean;
  /**
   * The stall the worn cape's emote starts, or null without a cape that has one.
   *
   * @category Stalls and interfaces
   */
  readonly capeStall: StallName | null;
  /**
   * Returns whether the player has what the stall needs. The Uri transform needs no item, and a wrong PIN stall needs
   * no more wrong PINs yet than come before it.
   *
   * @example
   * ```ts
   * if (d.me.canStall("herblore-cape")) {
   *   yield* d.stall("herblore-cape");
   * }
   * ```
   *
   * @category Stalls and interfaces
   */
  canStall(name: StallName): boolean;
  /**
   * Returns the combat tab button picked for the weapon, which it starts on when wielded, from 0 at the top left.
   *
   * @category Fighting
   */
  styleFor(weapon: WeaponKind | null): number;
  /**
   * Returns the chance the weapon's spec alone kills a full-health fighter or ranger of the wave, answering the call.
   * It counts the gear worn now with the weapon and the `wield` items the player holds put on, and the potion boosts
   * holding now. Claws swing in the style the call needs, and the magic shortbow (i) on Rapid.
   *
   * @example
   * ```ts
   * const melee = ["void-melee-helm", "amulet-of-rancour"] as const;
   * const ranged = ["void-ranger-helm", "necklace-of-rupture", "bullet-arrow"] as const;
   * const claws = d.me.specKillChance("burning-claws", "fighter", "controlled", melee);
   * const msb = d.me.specKillChance("magic-shortbow-i", "fighter", "controlled", ranged);
   * ```
   *
   * @category Fighting
   */
  specKillChance(weapon: KillingSpec, target: CombatKind, call: AttackStyle, wield?: readonly ItemKind[]): number;
}
