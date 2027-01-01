// The clicks scripts send, as the "ba-sim" module types them.

import type { ChatChannel, EggAim, EggColor, HornCall, Tile, TrapName } from "./game-terms";
import type { EquipmentSlot, Food, HealerStock, ItemKind, PoisonFood } from "./items";
import type { CombatKind } from "./npc-views";

/**
 * An option on the pet rock's options menu, in its order.
 *
 * @category Basic actions
 */
export type RockOption = "talk" | "stroke" | "feed" | "fetch" | "stay";

/**
 * An emote the sim plays:
 *
 * - `"skill-cape"`: stalls for the worn skillcape's emote (e.g. 14 ticks for Herblore), a tick longer when started while
 *   moving. It needs a skillcape worn, so wield one first, on the same tick or earlier.
 * - `"uri-transform"`: a stall that needs no item.
 * - `"zombie-hand"`: stalls only the player's own movement, so they can pick up an item beside them without stepping.
 *
 * @category Basic actions
 */
export type EmoteName = "skill-cape" | "zombie-hand" | "uri-transform";

/**
 * A standard spellbook spell that targets an NPC, which scripts cast without runes for red click lures.
 *
 * @category Basic actions
 */
export type NpcSpell =
  | "Wind Strike"
  | "Confuse"
  | "Water Strike"
  | "Earth Strike"
  | "Weaken"
  | "Fire Strike"
  | "Wind Bolt"
  | "Curse"
  | "Bind"
  | "Water Bolt"
  | "Earth Bolt"
  | "Fire Bolt"
  | "Crumble Undead"
  | "Wind Blast"
  | "Water Blast"
  | "Iban Blast"
  | "Snare"
  | "Magic Dart"
  | "Earth Blast"
  | "Fire Blast"
  | "Saradomin Strike"
  | "Claws of Guthix"
  | "Flames of Zamorak"
  | "Wind Wave"
  | "Water Wave"
  | "Vulnerability"
  | "Earth Wave"
  | "Enfeeble"
  | "Fire Wave"
  | "Entangle"
  | "Stun"
  | "Wind Surge"
  | "Water Surge"
  | "Earth Surge"
  | "Fire Surge";

/**
 * A prayer in the prayer tab, with every prayer unlocked.
 *
 * @category Basic actions
 */
export type PrayerName =
  | "Thick Skin"
  | "Burst of Strength"
  | "Clarity of Thought"
  | "Sharp Eye"
  | "Mystic Will"
  | "Rock Skin"
  | "Superhuman Strength"
  | "Improved Reflexes"
  | "Rapid Restore"
  | "Rapid Heal"
  | "Protect Item"
  | "Hawk Eye"
  | "Mystic Lore"
  | "Steel Skin"
  | "Ultimate Strength"
  | "Incredible Reflexes"
  | "Protect from Magic"
  | "Protect from Missiles"
  | "Protect from Melee"
  | "Deadeye"
  | "Mystic Vigour"
  | "Retribution"
  | "Redemption"
  | "Smite"
  | "Preserve"
  | "Chivalry"
  | "Zeal"
  | "Rigour"
  | "Augury";

/**
 * Something a player can walk to and operate.
 *
 * @category Basic actions
 */
export type Target =
  | { readonly kind: "ground-item"; readonly tile: Tile; readonly item: ItemKind }
  | { readonly kind: "dispenser"; readonly take?: Food }
  | { readonly kind: "healer-dispenser"; readonly take?: HealerStock }
  | { readonly kind: "trap"; readonly trap: TrapName }
  | { readonly kind: "healer"; readonly id: number; readonly food: PoisonFood }
  /** An egg launcher, whose menu opens once the player arrives. */
  | { readonly kind: "launcher"; readonly tile: Tile }
  /** An egg hopper, which takes all the eggs that fit. */
  | { readonly kind: "hopper"; readonly tile: Tile }
  /** The collector converter, which changes the color of the eggs held. */
  | { readonly kind: "converter" }
  | { readonly kind: "attacker-dispenser" }
  /** Attacks a fighter or ranger until it dies. A stand-in attack kills it with one shot, given arrows. */
  | { readonly kind: "attack"; readonly npc: CombatKind; readonly id: number }
  /** Using an item that has no effect on the target, e.g. worms on a teammate. */
  | { readonly kind: "use"; readonly item: ItemKind; readonly on: UseOn }
  /**
   * An op on the scenery whose south-west corner is on the tile, e.g. "Dunk" on a lava crater. It only shows a message
   * so far.
   */
  | { readonly kind: "scenery"; readonly tile: Tile; readonly op: string }
  /**
   * A spell cast at an NPC (e.g. "Wind Strike"), which fails for want of runes but makes it the NPC the player last
   * interacted with. While the player stands under that NPC and paths from another interact click, it can't path.
   */
  | {
      readonly kind: "cast";
      readonly spell: NpcSpell;
      readonly npc: { readonly kind: "healer" | "runner" | CombatKind; readonly id: number };
    };

/**
 * Something a player can use an inventory item on.
 *
 * @category Basic actions
 */
export type UseOn =
  | { readonly kind: "ground-item"; readonly tile: Tile; readonly item: ItemKind }
  | { readonly kind: "dispenser" }
  | { readonly kind: "healer-dispenser" }
  | { readonly kind: "trap"; readonly trap: TrapName }
  | { readonly kind: "healer"; readonly id: number }
  | { readonly kind: "runner"; readonly id: number }
  | { readonly kind: "launcher"; readonly tile: Tile }
  | { readonly kind: "hopper"; readonly tile: Tile }
  | { readonly kind: "converter" }
  | { readonly kind: "attacker-dispenser" }
  | { readonly kind: CombatKind; readonly id: number }
  /** A teammate, by their place in the game's participants. */
  | { readonly kind: "player"; readonly index: number }
  | {
      readonly kind: "object";
      readonly id: number;
      readonly name: string;
      readonly tile: Tile;
      readonly width: number;
      readonly height: number;
    };

/**
 * A click, applied on the tick after it is sent. `slot` counts inventory slots from 0. `ctrl` marks a click with ctrl
 * held, which walks when run is on, or runs when it is off, until the path ends.
 *
 * @category Basic actions
 */
export type Command =
  | { readonly type: "walk"; readonly target: Tile; readonly ctrl?: true }
  | { readonly type: "interact"; readonly target: Target; readonly ctrl?: true }
  | { readonly type: "drop"; readonly slot: number }
  /** Destroys food at once. Other items, e.g. the healer's vial, open a confirm first. */
  | { readonly type: "destroy"; readonly slot: number }
  /** Answers the open destroy confirm. Yes destroys the item on the next tick. */
  | { readonly type: "confirm-destroy"; readonly yes: boolean }
  | { readonly type: "swap"; readonly from: number; readonly to: number }
  | { readonly type: "empty-bag" }
  /** Uses one inventory item on another. */
  | { readonly type: "use-item"; readonly from: number; readonly to: number }
  /** Casts alchemy on an inventory item. A healer's horn gives 0 gp, so this frees its slot. */
  | { readonly type: "alch"; readonly spell: "low" | "high"; readonly slot: number }
  /** Fires an egg from the launcher the player has open. */
  | { readonly type: "fire"; readonly egg: EggColor; readonly at: EggAim }
  /** Closes the launcher's menu with its close button. */
  | { readonly type: "close-launcher" }
  /** Wears the gear in the inventory slot, before an attack clicked on the same tick. */
  | { readonly type: "wield"; readonly slot: number }
  /** Moves the worn item into the inventory. */
  | { readonly type: "remove"; readonly slot: EquipmentSlot }
  /** Lights or unlights the spec bar. */
  | { readonly type: "toggle-spec" }
  /** Picks a combat tab button, from 0 at the top left. */
  | { readonly type: "attack-style"; readonly button: number }
  /** Tells the partner a call with the role's horn. */
  | { readonly type: "tell"; readonly call: HornCall }
  /** Types a message in the channel, applied at once even while the player is busy. */
  | { readonly type: "chat"; readonly channel: ChatChannel; readonly text: string }
  /** Performs an emote. See {@link EmoteName} for what each does. */
  | { readonly type: "emote"; readonly emote: EmoteName }
  | { readonly type: "toggle-run" }
  /**
   * Reads a forcing item: a scrawled note, translated note or stone tablet. This closes the open interface and opens
   * the item's first one. The BA scroll only sends a game message.
   *
   * The scroller's interfaces hold spawn checks and the wave end check until something closes them. The item's second
   * one queues with the read and opens once nothing else is open. Strong events (a shot, hopper load, hit, call change or
   * penance death) join the same queue, and each closes the interface that's open when its turn comes. So an event closes
   * a lone note and its second, but leaves the last of a note and tablet's. An arrow in flight closes everything until
   * it lands, and so does a call change from the tick before it (e.g. 30.0).
   *
   * If the tablet's second interface is already queued, reading it again only closes the open interface and stops the
   * player.
   */
  | { readonly type: "read"; readonly slot: number }
  /**
   * Feels a locator orb, which closes the open interface and splats the player for 0 in BA. The splat is a hit, so it
   * also closes the interface queued before it.
   */
  | { readonly type: "feel"; readonly slot: number }
  /**
   * Drinks a potion dose or the shrink-me-quick. Divine potions cost 10 hitpoints and last for the rest of the wave:
   * super combat boosts attack, strength and defence, and ranging boosts ranged. The shrink-me-quick stalls for 3 ticks
   * and keeps the player walking, unless a hit, poisoning or call change comes due. The scroller's stall ends with a
   * message box, which holds spawn checks until something closes it.
   */
  | { readonly type: "drink"; readonly slot: number }
  /** Studies Nuff's certificate, which stalls for 2 ticks and keeps the player walking as the shrink-me-quick does. */
  | { readonly type: "study"; readonly slot: number }
  /** Preaches from the Book of Egg, which stalls for 6 ticks and stops the player. */
  | { readonly type: "preach"; readonly slot: number }
  /** Scans with the commorb v2, which stalls for 2 ticks and stops the player. Combat refuses it. */
  | { readonly type: "scan"; readonly slot: number }
  /** Interacts with the pet rock, which opens its options menu, the scroller's open interface. */
  | { readonly type: "pet-rock"; readonly slot: number }
  /**
   * Picks an option on the pet rock's open options menu. Stroke stalls for 5 ticks, and Fetch and Stay show a line
   * whose continue stalls for 18 and 17 ticks. Combat refuses each stall.
   */
  | { readonly type: "rock-option"; readonly option: RockOption }
  /** Clicks to continue the chat line open, which starts the pet rock's Fetch or Stay. */
  | { readonly type: "continue" }
  /** Clicks the Account Management tab's Bond Pouch button, which opens the bank PIN pad. */
  | { readonly type: "bond-pouch" }
  /**
   * Enters a 4-digit PIN on the open bank PIN pad, which closes it. Every PIN is wrong: the 2nd in a row stalls for 20
   * ticks and the 3rd for 30, each keeping the player's path. The pad opens again as the stall ends, and the player can't
   * move or act until a click closes it, e.g. a walk or `close-interface`.
   */
  | { readonly type: "enter-pin"; readonly pin: string }
  /**
   * Closes the scroller's open interface, as Escape or "Click here to continue" does. If it was a forcing item's first,
   * its second opens. Most other clicks close it too, e.g. a walk or an equip. `escape` marks Escape, which replays
   * don't show as a click.
   */
  | { readonly type: "close-interface"; readonly escape?: true }
  /**
   * Clicks a prayer, which BA answers with a message box. The scroller's box holds spawn checks and the wave end check
   * until something closes it, e.g. a strong event (a shot, hopper load, hit, call change or penance death). If the
   * player is busy, e.g. with a skillcape emote, a box queues for when the stall ends, and any strong event that comes
   * after the click closes it. An open interface also holds the player's pending action, e.g. a pickup, but not their walk to it.
   */
  | { readonly type: "prayer"; readonly prayer: PrayerName }
  /** Examines a thing by its menu name, which sends its examine text to the chatbox. */
  | { readonly type: "examine"; readonly kind: "npc" | "object" | "item"; readonly name: string };
