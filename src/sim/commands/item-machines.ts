import { takeArrows } from "../combat/arrows";
import type { Target } from "./commands";
import { stock, takeFood } from "../items/defender-actions";
import type { Game, Role } from "../game";
import { stockPoison, takePoison } from "../items/healer-actions";
import type { Player } from "../player/player";
import { refusesRole } from "./role-refusal";

type MachineTarget = Extract<Target, { kind: "dispenser" | "healer-dispenser" | "attacker-dispenser" }>;

/** An item machine, by its click target's kind. */
export type ItemMachine = MachineTarget["kind"];

/** Each item machine's role and name. */
export const ITEM_MACHINES = {
  dispenser: { role: "defender", name: "Defender item machine" },
  "healer-dispenser": { role: "healer", name: "Healer item machine" },
  "attacker-dispenser": { role: "attacker", name: "Attacker item machine" },
} as const satisfies Record<ItemMachine, { readonly role: Role; readonly name: string }>;

/** Operates an item machine. Every role sees its options, but the server refuses players without its role. */
export function operateMachine(game: Game, player: Player, target: MachineTarget): void {
  const { role, name } = ITEM_MACHINES[target.kind];
  if (refusesRole(game, player, role, name)) {
    return;
  }
  switch (target.kind) {
    case "dispenser":
      if (target.take === undefined) {
        stock(game, player);
      } else {
        takeFood(game, player, target.take);
      }
      break;
    case "healer-dispenser":
      if (target.take === undefined) {
        stockPoison(game, player);
      } else {
        takePoison(game, player, target.take);
      }
      break;
    case "attacker-dispenser":
      if (!takeArrows(game, player)) {
        return;
      }
      break;
  }
  game.machineUsedOn[target.kind] = game.ticks;
}
