import type { Command } from "../../sim/commands/commands";
import { STALL_ITEMS, STALL_SHIELDS, type GearKind, type StallItem, type StallShield } from "../../sim/items/items";
import type { RockOption } from "../../sim/items/pet-rock";
import type { Player } from "../../sim/player/player";
import { CAPE_STALLS, ITEM_STALLS, SHIELD_STALLS } from "../../sim/items/stall-items";
import type { StallName } from "../../sim/wave/stalls";
import type { Clicks } from "./clicks";

/** What the player starts a stall with, or null if they have nothing for it. */
type StallSource =
  | { readonly kind: "item"; readonly item: StallItem }
  | { readonly kind: "shield"; readonly shield: StallShield }
  | { readonly kind: "worn-cape" }
  | { readonly kind: "carried-cape"; readonly cape: GearKind }
  | { readonly kind: "emote" }
  | { readonly kind: "pet-rock"; readonly option: RockOption }
  /** The wrong PINs to enter before the one that stalls. */
  | { readonly kind: "pin"; readonly first: number };

/** The clicks of each tick, one list per tick, the last of which starts the stall. */
export type StallSteps = readonly (readonly Command[])[];

// the stalls the emotes tab plays without an item
const EMOTE_STALLS: ReadonlySet<StallName> = new Set(["uri-emote"]);
const ROCK_STALLS: Readonly<Partial<Record<StallName, RockOption>>> = {
  "stroke-rock": "stroke",
  "fetch-rock": "fetch",
  "stay-rock": "stay",
};
// the wrong PIN in a row that starts each PIN stall
const PIN_STALLS: Readonly<Partial<Record<StallName, number>>> = { "wrong-pin-2x": 2, "wrong-pin-3x": 3 };
// the PIN a script enters, and the ticks it takes to click its digits after the pad opens (stand-in)
const WRONG_PIN = "0000";
const PIN_TYPING_TICKS = 2;

function stallSource(player: Player, name: StallName): StallSource | null {
  const item = STALL_ITEMS.find((kind) => ITEM_STALLS[kind].stall === name);
  if (item !== undefined && player.inventory.count(item) > 0) {
    return { kind: "item", item };
  }
  const shield = STALL_SHIELDS.find((kind) => SHIELD_STALLS[kind] === name);
  if (shield !== undefined && player.inventory.count(shield) > 0) {
    return { kind: "shield", shield };
  }
  return capeSource(player, name) ?? otherSource(player, name);
}

function capeSource(player: Player, name: StallName): StallSource | null {
  const capes = Object.entries(CAPE_STALLS)
    .filter(([, stall]) => stall === name)
    .map(([cape]) => cape as GearKind);
  const worn = player.equipment.get("cape")?.kind;
  if (worn !== undefined && capes.includes(worn)) {
    return { kind: "worn-cape" };
  }
  const cape = capes.find((kind) => player.inventory.count(kind) > 0);
  return cape === undefined ? null : { kind: "carried-cape", cape };
}

// a pet rock's option, wrong PINs, or an emote that needs no item
function otherSource(player: Player, name: StallName): StallSource | null {
  const option = ROCK_STALLS[name];
  if (option !== undefined) {
    return player.inventory.count("pet-rock") > 0 ? { kind: "pet-rock", option } : null;
  }
  const wrongPin = PIN_STALLS[name];
  if (wrongPin !== undefined) {
    return player.wrongPins < wrongPin ? { kind: "pin", first: wrongPin - 1 - player.wrongPins } : null;
  }
  return EMOTE_STALLS.has(name) ? { kind: "emote" } : null;
}

/**
 * Returns whether the player has what the stall needs: its item carried or worn, an emote that needs none, or for a
 * wrong PIN stall, no more wrong PINs yet than come before it.
 */
export function canStall(player: Player, name: StallName): boolean {
  return stallSource(player, name) !== null;
}

/** Returns the click that wears the stall's skillcape if it's carried, or none when it's worn or the stall needs none. */
export function stallCapeWield(player: Player, clicks: Clicks, name: StallName): Command[] {
  const source = stallSource(player, name);
  return source?.kind === "carried-cape" ? clicks.wield(source.cape) : [];
}

/**
 * Returns the clicks that start the stall, tick by tick: a stall item's option, a shield's Wield, a cape's emote
 * (wearing the cape first if it's carried) or an emote on one tick. A pet rock's option waits a tick for its menu, and
 * Fetch's and Stay's continue another for their line. A wrong PIN stall opens the pad and enters the PIN once its digits
 * are clicked, after any wrong PINs that come before it. Returns null without the item.
 */
export function stallClicks(player: Player, clicks: Clicks, name: StallName): StallSteps | null {
  const source = stallSource(player, name);
  switch (source?.kind) {
    case "item":
      return [clicks[ITEM_STALLS[source.item].option](source.item)];
    case "shield":
      return [clicks.wield(source.shield)];
    case "worn-cape":
      return [[clicks.emote("skill-cape")]];
    case "carried-cape":
      return [[...clicks.wield(source.cape), clicks.emote("skill-cape")]];
    case "emote":
      return [[clicks.emote("uri-transform")]];
    case "pet-rock":
      return rockSteps(clicks, source.option);
    case "pin":
      return new Array<StallSteps>(source.first + 1).fill(pinSteps(clicks)).flat();
    default:
      return null;
  }
}

function rockSteps(clicks: Clicks, option: RockOption): StallSteps {
  const steps = [clicks.petRock(), [clicks.rockOption(option)]];
  return option === "stroke" ? steps : [...steps, [clicks.continueChat()]];
}

function pinSteps(clicks: Clicks): StallSteps {
  const typing = new Array<Command[]>(PIN_TYPING_TICKS - 1).fill([]);
  return [[clicks.bondPouch()], ...typing, [clicks.enterPin(WRONG_PIN)]];
}
