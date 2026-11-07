import type { Food, HealerStock } from "../sim/items";
import type { MenuOption } from "./menu-options";

export const DEFENDER_MACHINE = "Defender item machine";
export const HEALER_MACHINE = "Healer item machine";

/** A target's lines by where the client sorts them: above Walk here, below it, and below every Examine. */
export interface TargetLines {
  readonly actions: readonly MenuOption[];
  readonly examines?: readonly MenuOption[];
  readonly last?: readonly MenuOption[];
}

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
    examines: [{ action: "Examine", target, command: null }],
  };
}

// the game sorts Take-Meat, the object's fifth option, below Walk here and Examine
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
    examines: [{ action: "Examine", target, command: null }],
    last: takeMeatBelowWorms ? [] : [meat],
  };
}
