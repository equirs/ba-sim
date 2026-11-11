import type { CombatKind } from "../combat-npcs/combat-npc";
import type { EggColor } from "../cannon/cannon";
import type { EggAim } from "../cannon/egg-targets";
import type { Command, TrapName } from "../commands";
import type { Food, HealerStock, ItemKind, PoisonFood } from "../items";
import type { Player } from "../player";
import type { HornCall } from "../horn-calls";
import type { StallName } from "../stalls";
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

  emptyBag(): Command {
    return { type: "empty-bag" };
  }

  takeArrows(): Command {
    return { type: "interact", target: { kind: "attacker-dispenser" } };
  }

  tell(call: HornCall): Command {
    return { type: "tell", call };
  }

  attack({ kind, id }: { readonly kind: CombatKind; readonly id: number }): Command {
    return { type: "interact", target: { kind: "attack", npc: kind, id, standIn: true } };
  }

  convertEggs(): Command {
    return { type: "interact", target: { kind: "converter" } };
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

  stall(name: StallName): Command {
    return { type: "stall", stall: name };
  }

  toggleRun(): Command {
    return { type: "toggle-run" };
  }
}
