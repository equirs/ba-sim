import type { Command } from "../commands/commands";
import { STALL_ITEMS, STALL_SHIELDS, type GearKind, type StallItem, type StallShield } from "../items/items";
import type { Player } from "../player/player";
import { CAPE_STALLS, ITEM_STALLS, SHIELD_STALLS } from "../items/stall-items";
import type { StallName } from "../wave/stalls";
import type { Clicks } from "./clicks";

/** What the player starts a stall with, or null if they have nothing for it. */
type StallSource =
  | { readonly kind: "item"; readonly item: StallItem }
  | { readonly kind: "shield"; readonly shield: StallShield }
  | { readonly kind: "worn-cape" }
  | { readonly kind: "carried-cape"; readonly cape: GearKind }
  | { readonly kind: "emote" };

// the stalls the emotes tab plays without an item
const EMOTE_STALLS: ReadonlySet<StallName> = new Set(["uri-emote"]);

function stallSource(player: Player, name: StallName): StallSource | null {
  const item = STALL_ITEMS.find((kind) => ITEM_STALLS[kind].stall === name);
  if (item !== undefined && player.inventory.count(item) > 0) {
    return { kind: "item", item };
  }
  const shield = STALL_SHIELDS.find((kind) => SHIELD_STALLS[kind] === name);
  if (shield !== undefined && player.inventory.count(shield) > 0) {
    return { kind: "shield", shield };
  }
  const capes = Object.entries(CAPE_STALLS)
    .filter(([, stall]) => stall === name)
    .map(([cape]) => cape as GearKind);
  const worn = player.equipment.get("cape")?.kind;
  if (worn !== undefined && capes.includes(worn)) {
    return { kind: "worn-cape" };
  }
  const cape = capes.find((kind) => player.inventory.count(kind) > 0);
  if (cape !== undefined) {
    return { kind: "carried-cape", cape };
  }
  return EMOTE_STALLS.has(name) ? { kind: "emote" } : null;
}

/** Returns whether the player has what the stall needs: its item carried or worn, or an emote that needs none. */
export function canStall(player: Player, name: StallName): boolean {
  return stallSource(player, name) !== null;
}

/** Returns the click that wears the stall's skillcape if it's carried, or none when it's worn or the stall needs none. */
export function stallCapeWield(player: Player, clicks: Clicks, name: StallName): Command[] {
  const source = stallSource(player, name);
  return source?.kind === "carried-cape" ? clicks.wield(source.cape) : [];
}

/**
 * Returns the clicks that start the stall with the player's own item: a stall item's option, a shield's Wield, or a
 * cape's emote, wearing the cape first if it's carried. An emote stall clicks its emote. Returns null without the item.
 */
export function stallClicks(player: Player, clicks: Clicks, name: StallName): Command[] | null {
  const source = stallSource(player, name);
  switch (source?.kind) {
    case "item":
      return clicks[ITEM_STALLS[source.item].option](source.item);
    case "shield":
      return clicks.wield(source.shield);
    case "worn-cape":
      return [clicks.capeEmote()];
    case "carried-cape":
      return [...clicks.wield(source.cape), clicks.capeEmote()];
    case "emote":
      return [clicks.uriTransform()];
    default:
      return null;
  }
}
