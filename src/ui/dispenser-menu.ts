import { ITEM_MACHINES } from "../sim/item-machines";
import type { Food, HealerStock } from "../sim/items";
import { examineOption, type MenuOption } from "./menu-options";
import type { TargetLines } from "./target-lines";

export const DEFENDER_MACHINE = ITEM_MACHINES.dispenser.name;
export const HEALER_MACHINE = ITEM_MACHINES["healer-dispenser"].name;

export function defenderDispenserLines(): TargetLines {
  const target = { name: DEFENDER_MACHINE, kind: "object" } as const;
  const take = (food: Food, action: string): MenuOption => ({
    action,
    target,
    command: { type: "interact", target: { kind: "dispenser", take: food } },
  });
  return {
    actions: [
      { action: "Stock-Up", target, command: { type: "interact", target: { kind: "dispenser" } } },
      take("crackers", "Take-Crackers"),
      take("tofu", "Take-Tofu"),
      take("worms", "Take-Worms"),
    ],
    examines: [examineOption("object", target.name)],
  };
}

// the game deprioritizes Take-Meat, the object's fifth option
export function healerDispenserLines(takeMeatBelowWorms: boolean): TargetLines {
  const target = { name: HEALER_MACHINE, kind: "object" } as const;
  const take = (item: HealerStock, action: string): MenuOption => ({
    action,
    target,
    command: { type: "interact", target: { kind: "healer-dispenser", take: item } },
  });
  const meat = take("poisoned-meat", "Take-Meat");
  return {
    actions: [
      { action: "Stock-Up", target, command: { type: "interact", target: { kind: "healer-dispenser" } } },
      take("vial", "Take-Vial"),
      take("poisoned-tofu", "Take-Tofu"),
      take("poisoned-worms", "Take-Worms"),
      ...(takeMeatBelowWorms ? [meat] : []),
    ],
    examines: [examineOption("object", target.name)],
    lowered: takeMeatBelowWorms ? [] : [meat],
  };
}
