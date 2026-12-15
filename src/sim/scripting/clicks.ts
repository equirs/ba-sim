import type { ChatChannel } from "../wave/chat";
import type { CombatKind } from "../penance/combat-npcs/combat-npc";
import type { EggColor } from "../cannon/cannon";
import type { EggAim } from "../cannon/egg-targets";
import type { Command, TrapName } from "../commands/commands";
import type { NpcRef, NpcSpell } from "../commands/spells";
import type { EggItem, Food, HealerStock, ItemKind, PoisonFood } from "../items/items";
import type { Player } from "../player/player";
import type { HornCall } from "../wave/horn-calls";
import type { PrayerName } from "../wave/prayers";
import type { RockOption } from "../items/pet-rock";
import type { Tile } from "../tile";
import type * as BaSim from "./module/core/api";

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

  stock(): Command {
    return { type: "interact", target: { kind: "dispenser" } };
  }

  repair(trap: TrapName = "east"): Command {
    return { type: "interact", target: { kind: "trap", trap } };
  }

  takeFood(food: Food): Command {
    return { type: "interact", target: { kind: "dispenser", take: food } };
  }

  stockPoison(): Command {
    return { type: "interact", target: { kind: "healer-dispenser" } };
  }

  takePoison(item: HealerStock): Command {
    return { type: "interact", target: { kind: "healer-dispenser", take: item } };
  }

  feed(healer: number, food: PoisonFood): Command {
    return { type: "interact", target: { kind: "healer", id: healer, food } };
  }

  openLauncher(at: Tile): Command {
    return { type: "interact", target: { kind: "launcher", tile: at } };
  }

  loadHopper(at: Tile): Command {
    return { type: "interact", target: { kind: "hopper", tile: at } };
  }

  loadOneEgg(at: Tile, egg: EggItem): Command {
    return { type: "interact", target: { kind: "use", item: egg, on: { kind: "egg-hopper", tile: at } } };
  }

  emptyBag(): Command {
    return { type: "empty-bag" };
  }

  takeArrows(): Command {
    return { type: "interact", target: { kind: "attacker-dispenser" } };
  }

  tell(call: HornCall): Command {
    return { type: "tell", call };
  }

  chat(text: string, channel: ChatChannel = "friends"): Command {
    return { type: "chat", channel, text };
  }

  attack({ kind, id }: { readonly kind: CombatKind; readonly id: number }): Command {
    return { type: "interact", target: { kind: "attack", npc: kind, id } };
  }

  wield(kind: ItemKind): Command[] {
    const slot = this.#player.inventory.slots.indexOf(kind);
    return slot === -1 ? [] : [{ type: "wield", slot }];
  }

  attackStyle(button: number): Command {
    return { type: "attack-style", button };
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

  toggleSpec(): Command {
    return { type: "toggle-spec" };
  }

  convertEggs(): Command {
    return { type: "interact", target: { kind: "converter" } };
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

  drop(kind: ItemKind, count = 1): Command[] {
    const slots = this.#player.inventory.slots.flatMap((item, slot) => (item === kind ? [slot] : [])).slice(0, count);
    return slots.map((slot) => ({ type: "drop", slot }));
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
