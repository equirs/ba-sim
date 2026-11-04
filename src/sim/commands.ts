import type { Food, HealerStock, ItemKind, PoisonFood } from "./items";
import type { StallName } from "./stalls";
import type { Tile } from "./tile";

export type TrapName = "east" | "west";

/** Something a player can walk to and operate. */
export type Target =
  | { readonly kind: "ground-item"; readonly tile: Tile; readonly item: ItemKind }
  | { readonly kind: "dispenser"; readonly take?: Food }
  | { readonly kind: "healer-dispenser"; readonly take?: HealerStock }
  | { readonly kind: "trap"; readonly trap: TrapName }
  | { readonly kind: "healer"; readonly id: number; readonly food: PoisonFood };

/** A player input, applied on the tick after it is queued. */
export type Command =
  | { readonly type: "walk"; readonly target: Tile }
  | { readonly type: "interact"; readonly target: Target }
  | { readonly type: "drop"; readonly slot: number }
  | { readonly type: "destroy"; readonly slot: number }
  | { readonly type: "swap"; readonly from: number; readonly to: number }
  | { readonly type: "emote" }
  | { readonly type: "stall"; readonly stall: StallName }
  | { readonly type: "toggle-run" };
