import type { ChatChannel } from "../../sim/wave/chat";
import type { EggColor } from "../../sim/cannon/cannon";
import type { EggAim } from "../../sim/cannon/egg-targets";
import type { Command, TrapName } from "../../sim/commands/commands";
import type { NpcRef, NpcSpell } from "../../sim/commands/spells";
import type { EggItem, ItemKind } from "../../sim/items/items";
import type { Player } from "../../sim/player/player";
import type { HornCall } from "../../sim/wave/horn-calls";
import type { PrayerName } from "../../sim/wave/prayers";
import type { RockOption } from "../../sim/items/pet-rock";
import type { Tile } from "../../sim/tile";
import type * as BaSim from "../../ba-sim/core/api";

export class Clicks implements BaSim.Clicks {
  readonly #player: Player;

  constructor(player: Player) {
    this.#player = player;
  }

  walk(to: Tile): Command {
    return { type: "walk", target: to };
  }

  again(): Command[] {
    const target = this.#player.interaction;
    if (target === null) {
      return [];
    }
    // a ctrl-click's run override carries on with the path
    return [{ type: "interact", target, ...(this.#player.pathRunning === null ? {} : { ctrl: true }) }];
  }

  take(at: Tile, item: ItemKind): Command {
    return { type: "interact", target: { kind: "ground-item", tile: at, item } };
  }

  repair(trap: TrapName = "east"): Command {
    return { type: "interact", target: { kind: "trap", trap } };
  }

  openLauncher(at: Tile): Command {
    return { type: "interact", target: { kind: "launcher", tile: at } };
  }

  loadHopper(at: Tile): Command {
    return { type: "interact", target: { kind: "hopper", tile: at } };
  }

  loadOneEgg(at: Tile, egg: EggItem): Command {
    return { type: "interact", target: { kind: "use", item: egg, on: { kind: "hopper", tile: at } } };
  }

  tell(call: HornCall): Command {
    return { type: "tell", call };
  }

  chat(text: string, channel: ChatChannel = "friends"): Command {
    return { type: "chat", channel, text };
  }

  wield(kind: ItemKind): Command[] {
    const slot = this.#player.inventory.slots.indexOf(kind);
    return slot === -1 ? [] : [{ type: "wield", slot }];
  }

  use(item: ItemKind, on: ItemKind): Command[] {
    const from = this.#player.inventory.slots.indexOf(item);
    const to = this.#player.inventory.slots.indexOf(on);
    return from === -1 || to === -1 ? [] : [{ type: "use-item", from, to }];
  }

  read(kind: ItemKind): Command[] {
    const slot = this.#player.inventory.slots.indexOf(kind);
    return slot === -1 ? [] : [{ type: "read", slot }];
  }

  feel(kind: ItemKind): Command[] {
    return this.#slotClick("feel", kind);
  }

  drink(kind: ItemKind): Command[] {
    return this.#slotClick("drink", kind);
  }

  study(kind: ItemKind): Command[] {
    return this.#slotClick("study", kind);
  }

  preach(kind: ItemKind): Command[] {
    return this.#slotClick("preach", kind);
  }

  scan(kind: ItemKind): Command[] {
    return this.#slotClick("scan", kind);
  }

  capeEmote(): Command {
    return { type: "cape-emote" };
  }

  #slotClick(type: "feel" | "drink" | "study" | "preach" | "scan" | "pet-rock", kind: ItemKind): Command[] {
    const slot = this.#player.inventory.slots.indexOf(kind);
    return slot === -1 ? [] : [{ type, slot }];
  }

  closeInterface(): Command {
    return { type: "close-interface" };
  }

  cast(npc: NpcRef, spell: NpcSpell = "Wind Strike"): Command {
    return { type: "interact", target: { kind: "cast", spell, npc } };
  }

  scenery(at: Tile, op: string): Command {
    return { type: "interact", target: { kind: "scenery", tile: at, op } };
  }

  fire(egg: EggColor, at: EggAim): Command {
    return { type: "fire", egg, at };
  }

  closeLauncher(): Command {
    return { type: "close-launcher" };
  }

  confirmDestroy(yes = true): Command {
    return { type: "confirm-destroy", yes };
  }

  drop(count: number, kind: ItemKind): Command[] {
    const slots = this.#player.inventory.slots.flatMap((item, slot) => (item === kind ? [slot] : [])).slice(0, count);
    return slots.map((slot) => ({ type: "drop", slot }));
  }

  destroy(count: number, kind: ItemKind): Command[] {
    const { slots } = this.#player.inventory;
    const held = slots.filter((item) => item === kind).length;
    // destroying removes the first of the kind, so clicks on the last slot keep landing
    const slot = slots.lastIndexOf(kind);
    return Array.from({ length: Math.min(count, held) }, () => ({ type: "destroy", slot }));
  }

  emote(): Command {
    return { type: "emote" };
  }

  uriTransform(): Command {
    return { type: "uri-transform" };
  }

  petRock(kind: ItemKind): Command[] {
    return this.#slotClick("pet-rock", kind);
  }

  rockOption(option: RockOption): Command {
    return { type: "rock-option", option };
  }

  continueChat(): Command {
    return { type: "continue" };
  }

  bondPouch(): Command {
    return { type: "bond-pouch" };
  }

  enterPin(pin: string): Command {
    return { type: "enter-pin", pin };
  }

  toggleRun(): Command {
    return { type: "toggle-run" };
  }

  prayer(name: PrayerName): Command {
    return { type: "prayer", prayer: name };
  }

  ctrl(click: Command): Command {
    return click.type === "walk" || click.type === "interact" ? { ...click, ctrl: true } : click;
  }
}
