// The clicks scripts send, as the "ba-sim" module types them.

import type {
  ChatChannel,
  EggAim,
  EggColor,
  EquipmentSlot,
  Food,
  HealerStock,
  HornCall,
  ItemKind,
  PoisonFood,
  StallName,
  Tile,
  TrapName,
} from "./api";
import type { CombatKind } from "./npc-views";

/** Something a player can walk to and operate. */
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
  | { readonly kind: "attack"; readonly npc: CombatKind; readonly id: number; readonly standIn?: boolean }
  /** Using an item that has no effect on the target, e.g. worms on a teammate. */
  | { readonly kind: "use"; readonly item: ItemKind; readonly on: UseOn };

/** Something a player can use an inventory item on. */
export type UseOn =
  | { readonly kind: "ground-item"; readonly tile: Tile; readonly item: ItemKind }
  | { readonly kind: "dispenser" }
  | { readonly kind: "healer-dispenser" }
  | { readonly kind: "trap"; readonly trap: TrapName }
  | { readonly kind: "healer"; readonly id: number }
  | { readonly kind: "runner"; readonly id: number }
  | { readonly kind: "egg-launcher"; readonly tile: Tile }
  | { readonly kind: "egg-hopper"; readonly tile: Tile }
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
  | { readonly type: "emote" }
  | { readonly type: "stall"; readonly stall: StallName }
  | { readonly type: "toggle-run" }
  /** Examines a thing by its menu name, which sends its examine text to the chatbox. */
  | { readonly type: "examine"; readonly kind: "npc" | "object" | "item"; readonly name: string };
