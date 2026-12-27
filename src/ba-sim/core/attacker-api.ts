import type { Clicks } from "./clicks";
import type { Command } from "./commands";
import type { AttackStyle, KillingSpec } from "./game-terms";
import type { XpDropView } from "./game-view";
import type { EggItem, ItemKind, PotionKind, WeaponKind } from "./items";
import type { CombatKind, CombatNpcView } from "./npc-views";
import type { PlayerApi, ScriptSteps } from "./player-api";
import type { PlayerView } from "./player-view";

/**
 * What an attacker script can see and do: the player API, plus fighting.
 *
 * @category Basic actions
 */
export interface AttackerApi extends PlayerApi {
  /** @category Game and player */
  readonly me: AttackerView;
  /** @category Sending clicks */
  readonly clicks: AttackerClicks;
  /** @category Game and player */
  readonly heard: AttackStyle | null;
  /** @category Game and player */
  readonly toTell: EggItem | null;
  /** @category Waiting */
  hearCall(): ScriptSteps<AttackStyle>;
}

/**
 * The clicks any role can send, plus the ones for fighting.
 *
 * @category Basic actions
 */
export interface AttackerClicks extends Clicks {
  /**
   * Returns a click that walks to the attacker item machine and takes arrows.
   *
   * @category Food and items
   */
  takeArrows(): Command;
  /**
   * Returns an attack on a fighter or ranger, which walks into range and attacks with the worn weapon until it dies.
   *
   * @example
   * ```ts
   * const fighter = a.game.combatNpcs.find((npc) => npc.kind === "fighter" && !npc.dying);
   * if (fighter !== undefined) {
   *   yield* a.send(...a.clicks.wield("dragon-claws"), a.clicks.attack(fighter));
   * }
   * ```
   *
   * @category Fighting
   */
  attack(npc: CombatNpcView): Command;
  /**
   * Returns a click on the combat tab button, from 0 at the top left.
   *
   * @category Fighting
   */
  attackStyle(button: number): Command;
  /**
   * Returns a click on the spec bar, which lights or unlights it.
   *
   * @category Fighting
   */
  toggleSpec(): Command;
}

/**
 * What an attacker script sees of its own player: what any role sees, plus their weapon, spec and XP drops.
 *
 * @category Reading game state
 */
export interface AttackerView extends PlayerView {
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
   * Returns how many more ticks the potion's boost holds, or 0 without one.
   *
   * @category Fighting
   */
  boostTicks(potion: PotionKind): number;
  /**
   * The player's XP drops, oldest first. A drop equal to the target's hitpoints means the hit kills it.
   *
   * @category Fighting
   */
  readonly xpDrops: readonly XpDropView[];
  /**
   * Returns the combat tab button the weapon starts on when wielded, which is the last one picked for it, from 0 at the
   * top left.
   *
   * @category Fighting
   */
  styleFor(weapon: WeaponKind | null): number;
  /**
   * Returns the chance that the weapon's spec alone kills a full-health fighter or ranger of the wave in the called
   * style. Counts the potion boosts active now and the gear worn now, with the weapon and any `wield` items the player
   * holds put on. Claws use the style that the call needs, and the magic shortbow (i) uses Rapid.
   *
   * @example
   * ```ts
   * const melee = ["void-melee-helm", "amulet-of-rancour"] as const;
   * const ranged = ["void-ranger-helm", "necklace-of-rupture", "bullet-arrow"] as const;
   * const claws = a.me.specKillChance("burning-claws", "fighter", "controlled", melee);
   * const msb = a.me.specKillChance("magic-shortbow-i", "fighter", "controlled", ranged);
   * ```
   *
   * @category Fighting
   */
  specKillChance(weapon: KillingSpec, target: CombatKind, call: AttackStyle, wield?: readonly ItemKind[]): number;
}
