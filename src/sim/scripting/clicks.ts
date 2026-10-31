import type { Command, TrapName } from "../commands";
import type { ItemKind } from "../items";
import type { Player } from "../player";
import type { StallName } from "../stalls";
import type { Tile } from "../tile";

/** Builds the commands for single clicks, to send several in one tick with `DefenderApi.send`. */
export class Clicks {
  constructor(private readonly player: Player) {}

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

  /** Returns drops of the first `count` items of the kind in the inventory, fewer if it holds fewer. */
  drop(kind: ItemKind, count = 1): Command[] {
    const slots = this.player.inventory.slots.flatMap((item, slot) => (item === kind ? [slot] : [])).slice(0, count);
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
