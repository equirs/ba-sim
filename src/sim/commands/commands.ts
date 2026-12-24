import type { ChatChannel } from "../wave/chat";
import type { CombatKind } from "../penance/combat-npcs/combat-npc";
import type { EggColor } from "../cannon/cannon";
import type { EggAim } from "../cannon/egg-targets";
import type { EquipmentSlot } from "../combat/gear";
import type { ExamineKind } from "./examines";
import type { Food, HealerStock, ItemKind, PoisonFood } from "../items/items";
import type { HornCall } from "../wave/horn-calls";
import type { PrayerName } from "../wave/prayers";
import type { RockOption } from "../items/pet-rock";
import type { Tile } from "../tile";
import type { NpcRef, NpcSpell } from "./spells";

export type TrapName = "east" | "west";

/** The alchemy spells the healer's explorer's ring casts. */
export type AlchSpell = "low" | "high";

/** Scenery the sim only knows from the client's scene, on the tiles it covers. */
export interface SceneObject {
  readonly kind: "object";
  readonly id: number;
  readonly name: string;
  /** The tile at the object's south-west corner. */
  readonly tile: Tile;
  readonly width: number;
  readonly height: number;
}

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
  | SceneObject;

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
  /** Attacks a fighter or ranger until it dies. */
  | { readonly kind: "attack"; readonly npc: CombatKind; readonly id: number }
  /** Using an item that has no effect on the target, e.g. worms on a teammate. */
  | { readonly kind: "use"; readonly item: ItemKind; readonly on: UseOn }
  /** An op on the scenery whose south-west corner is on the tile, e.g. "Dunk" on a lava crater. */
  | { readonly kind: "scenery"; readonly tile: Tile; readonly op: string }
  /** A spell cast at an NPC, which fails for want of runes but makes it the NPC the player last interacted with. */
  | { readonly kind: "cast"; readonly spell: NpcSpell; readonly npc: NpcRef };

/** A player input, applied on the tick after it is queued. `ctrl` marks a click with ctrl held, which inverts run. */
export type Command =
  | { readonly type: "walk"; readonly target: Tile; readonly ctrl?: true }
  | { readonly type: "interact"; readonly target: Target; readonly ctrl?: true }
  | { readonly type: "drop"; readonly slot: number }
  | { readonly type: "destroy"; readonly slot: number }
  /** Clicks Yes or No on the open destroy confirm. */
  | { readonly type: "confirm-destroy"; readonly yes: boolean }
  | { readonly type: "swap"; readonly from: number; readonly to: number }
  | { readonly type: "empty-bag" }
  /** Uses one inventory item on another. */
  | { readonly type: "use-item"; readonly from: number; readonly to: number }
  /** Casts alchemy on an inventory item. */
  | { readonly type: "alch"; readonly spell: AlchSpell; readonly slot: number }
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
  | { readonly type: "chat"; readonly channel: ChatChannel; readonly text: string }
  | { readonly type: "emote" }
  /** Performs the Uri transform emote, a stall that needs no item. */
  | { readonly type: "uri-transform" }
  | { readonly type: "toggle-run" }
  /** Reads a forcing item, whose interface holds the wave when the scroller reads it, or the scroll. */
  | { readonly type: "read"; readonly slot: number }
  /** Feels a locator orb, which splats the player for 0 in BA. */
  | { readonly type: "feel"; readonly slot: number }
  /** Drinks a dose of a potion, or the shrink-me-quick, which stalls. */
  | { readonly type: "drink"; readonly slot: number }
  /** Studies Nuff's certificate, which stalls. */
  | { readonly type: "study"; readonly slot: number }
  /** Preaches from the Book of Egg, which stalls. */
  | { readonly type: "preach"; readonly slot: number }
  /** Scans with the commorb, which stalls. */
  | { readonly type: "scan"; readonly slot: number }
  /** Interacts with the pet rock, which opens its options menu in the chatbox. */
  | { readonly type: "pet-rock"; readonly slot: number }
  /** Picks an option on the pet rock's open options menu. */
  | { readonly type: "rock-option"; readonly option: RockOption }
  /** Clicks to continue the chat line open, which starts the pet rock's Fetch or Stay. */
  | { readonly type: "continue" }
  /** Clicks the Account Management tab's Bond Pouch button, which opens the bank PIN pad. */
  | { readonly type: "bond-pouch" }
  /** Enters a PIN on the open bank PIN pad, which the client sends once its last digit is clicked. */
  | { readonly type: "enter-pin"; readonly pin: string }
  /** Performs the Skill Cape emote, which stalls with the worn cape's emote. */
  | { readonly type: "cape-emote" }
  /** Closes the open interface, as Escape (marked) or a click on a dialog's "Click here to continue" does. */
  | { readonly type: "close-interface"; readonly escape?: true }
  /** Clicks a prayer. BA forbids prayer: the server turns off what the client lit and opens a message box instead. */
  | { readonly type: "prayer"; readonly prayer: PrayerName }
  /** Examines a thing by its menu name, which sends the viewer its examine text. */
  | { readonly type: "examine"; readonly kind: ExamineKind; readonly name: string };

/** A click that sets where the player goes, which replaces the last one. */
type MoveCommand = Extract<Command, { type: "walk" | "interact" }>;

export function isMove(command: Command): command is MoveCommand {
  return command.type === "walk" || command.type === "interact";
}
