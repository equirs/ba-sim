import type { Command } from "../commands/commands";
import type { EmoteName } from "../commands/emotes";
import { isStallShield, type GearKind, type ItemKind, type StallItem, type StallShield } from "./items";
import type { CollisionMap } from "../map/collision-map";
import type { Game } from "../game";
import { rockStall } from "./pet-rock";
import { pinStall, reopenPinPad } from "./bank-pin";
import type { Player } from "../player/player";
import { STALLS, type StallName } from "../wave/stalls";
import { tile } from "../tile";

/** A stall item's own option and the stall it starts. */
export interface ItemStall {
  readonly option: "drink" | "study" | "preach" | "scan";
  readonly stall: StallName;
}

export const ITEM_STALLS: Readonly<Record<StallItem, ItemStall>> = {
  "shrink-me-quick": { option: "drink", stall: "shrink" },
  "nuffs-certificate": { option: "study", stall: "nuffs-study" },
  "book-of-egg": { option: "preach", stall: "book-of-egg" },
  "commorb-v2": { option: "scan", stall: "commorb" },
};

/** The stall each shield's Wield starts. */
export const SHIELD_STALLS: Readonly<Record<StallShield, StallName>> = {
  "mind-shield": "mind-shield",
  "elemental-shield": "elemental-shield",
};

/** The stall each cape's Skill Cape emote plays. Max cape variants play the max cape's. */
export const CAPE_STALLS: Readonly<Partial<Record<GearKind, StallName>>> = {
  "achievement-cape": "achievement-cape",
  "cooking-cape": "cooking-cape",
  "smithing-cape": "smithing-cape",
  "woodcutting-cape": "woodcutting-cape",
  "strength-cape": "strength-cape",
  "herblore-cape": "herblore-cape",
  "ranging-cape": "ranging-cape",
  "magic-cape": "magic-cape",
  "crafting-cape": "crafting-cape",
  "construction-cape": "construction-cape",
  "prayer-cape": "prayer-cape",
  "agility-cape": "agility-cape",
  "infernal-max-cape": "max-cape",
  "fire-max-cape": "max-cape",
  "dizanas-max-cape": "max-cape",
};

// the commorb's message once its Scan's stall ends
export const NOTHING_TO_SCAN = "You have nothing to scan for...";
export const ORB_IN_COMBAT = "You can't use the orb while you're in combat!";

// messages as a stall starts and ends
const STALL_MESSAGES: Readonly<Partial<Record<StallName, { readonly start?: string; readonly end?: string }>>> = {
  commorb: { end: NOTHING_TO_SCAN },
  "stroke-rock": { start: "You stroke your pet rock.", end: "Your rock seems much happier." },
};

/** Posts the message a stall shows as it starts, e.g. the pet rock's Stroke. */
export function startStall(game: Game, player: Player, stall: StallName): void {
  const text = STALL_MESSAGES[stall]?.start;
  if (text !== undefined) {
    game.message(text, player);
  }
}

/** Posts the message a stall shows once it ends, e.g. the commorb's, and opens a wrong PIN's pad again. */
export function finishStall(game: Game, player: Player, stall: StallName): void {
  if (STALLS[stall]?.reopensPinPad) {
    reopenPinPad(game, player);
  }
  const text = STALL_MESSAGES[stall]?.end;
  if (text !== undefined) {
    game.message(text, player);
  }
}

export const NO_SKILLCAPE = "You need to be wearing a skillcape in order to perform that emote.";
// stand-in text
export const NO_DIARY_EMOTE_ROOM = "You need a clear area to perform this emote.";

/** Returns whether the achievement cape's emote has the 2 walkable tiles south of the player it needs. */
export function hasDiaryEmoteRoom(map: CollisionMap, player: Player): boolean {
  const { x, y } = player.position;
  return map.isWalkable(tile(x, y - 1)) && map.isWalkable(tile(x, y - 2));
}

/** Returns the stall a click starts, or null if it starts none (e.g. a potion's Drink or a bow's Wield). */
export function stallOfClick(game: Game, player: Player, command: Command): StallName | null {
  switch (command.type) {
    case "rock-option":
    case "continue":
      return rockStall(game, player, command);
    case "enter-pin":
      return pinStall(game, player);
    default:
      return itemClickStall(player, command);
  }
}

// the stall an emote or item click starts
function itemClickStall(player: Player, command: Command): StallName | null {
  switch (command.type) {
    case "emote":
      return emoteStall(player, command.emote);
    case "wield":
      return shieldStall(player.inventory.slots[command.slot] ?? null);
    case "drink":
    case "study":
    case "preach":
    case "scan": {
      const found = itemStall(player.inventory.slots[command.slot] ?? null);
      return found?.option === command.type ? found.stall : null;
    }
    default:
      return null;
  }
}

// the zombie hand only stalls movement, which isn't one of these
function emoteStall(player: Player, emote: EmoteName): StallName | null {
  switch (emote) {
    case "skill-cape":
      return capeStall(player);
    case "uri-transform":
      return "uri-emote";
    case "zombie-hand":
      return null;
  }
}

/** Returns the stall of the worn cape's emote, if it has one. */
export function capeStall(player: Player): StallName | null {
  const cape = player.equipment.get("cape")?.kind;
  return cape === undefined ? null : (CAPE_STALLS[cape] ?? null);
}

function shieldStall(item: ItemKind | null): StallName | null {
  return item !== null && isStallShield(item) ? SHIELD_STALLS[item] : null;
}

function itemStall(item: ItemKind | null): ItemStall | null {
  return item !== null && Object.hasOwn(ITEM_STALLS, item) ? ITEM_STALLS[item as StallItem] : null;
}
