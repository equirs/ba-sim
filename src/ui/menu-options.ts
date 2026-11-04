import type { ClickTarget } from "../render/view";
import type { Command, TrapName } from "../sim/commands";
import type { Game } from "../sim/game";
import { isFood, isPoisonFood, ITEM_NAMES, type Food, type HealerStock, type ItemKind } from "../sim/items";
import type { Tile } from "../sim/tile";

/** What a menu option acts on, which the client colors by kind. */
export interface MenuTarget {
  readonly name: string;
  readonly kind: "item" | "object" | "npc";
}

/** A menu line's words: what it does, and what to, if anything. */
export interface MenuText {
  readonly action: string;
  readonly target: MenuTarget | null;
}

export interface MenuOption extends MenuText {
  /** The command the option queues, or null for one only the interface acts on (e.g. Examine). */
  readonly command: Command | null;
  /** The inventory slot the option selects to use on something. */
  readonly useSlot?: number;
}

export interface MenuContext {
  /** The inventory item selected to use on something, which limits the menu to its uses. */
  readonly selected?: ItemKind | null;
  /** Whether the healer dispenser's Take-Meat sits below Take-Worms instead of last. */
  readonly takeMeatBelowWorms?: boolean;
}

// a target's lines by where the client sorts them: above Walk here, below it, and below every Examine
interface TargetLines {
  readonly actions: readonly MenuOption[];
  readonly examines?: readonly MenuOption[];
  readonly last?: readonly MenuOption[];
}

/** Returns the line as the menu writes it, e.g. "Take Crackers". */
export function menuLabel({ action, target }: MenuText): string {
  return target === null ? action : `${action} ${target.name}`;
}

/**
 * Returns the right-click options for the targets under the pointer and the tile there, top first. The top option is
 * the left-click action.
 */
export function menuOptions(
  game: Game,
  targets: readonly ClickTarget[],
  t: Tile | null,
  { selected = null, takeMeatBelowWorms = false }: MenuContext = {},
): MenuOption[] {
  const lines = targets.map((target) =>
    selected === null ? targetLines(game, target, takeMeatBelowWorms) : { actions: useOptions(target, selected) },
  );
  // the client offers no walk while an item is selected, and a click off a target cancels it
  const walk: MenuOption[] =
    t !== null && selected === null
      ? [{ action: "Walk here", target: null, command: { type: "walk", target: t } }]
      : [];
  return [
    ...lines.flatMap(({ actions }) => actions),
    ...walk,
    ...lines.flatMap(({ examines }) => examines ?? []),
    ...lines.flatMap(({ last }) => last ?? []),
  ];
}

/**
 * Returns the options for an inventory item, top first. Defender food drops on left-click, as defenders set up with
 * menu swaps, and other items select to use. Shift-click destroys food. The horn's calls aren't simulated.
 */
export function itemOptions(slots: readonly (ItemKind | null)[], slot: number, shift: boolean): MenuOption[] {
  const item = slots[slot];
  if (item === null || item === undefined || item === "horn" || item === "healer-horn") {
    return [];
  }
  const target = { name: ITEM_NAMES[item], kind: "item" } as const;
  const use: MenuOption = { action: "Use", target, command: null, useSlot: slot };
  const drop: MenuOption = { action: "Drop", target, command: { type: "drop", slot } };
  const destroy: MenuOption = { action: "Destroy", target, command: { type: "destroy", slot } };
  if (isFood(item)) {
    return shift ? [destroy, drop] : [drop, destroy];
  }
  if (isPoisonFood(item)) {
    return shift ? [destroy, use, drop] : [use, drop, destroy];
  }
  return [use, drop];
}

// the sim only simulates using a healer's food on a penance healer
function useOptions(target: ClickTarget, item: ItemKind): MenuOption[] {
  if (target.kind !== "healer" || !isPoisonFood(item)) {
    return [];
  }
  return [
    {
      action: `Use ${ITEM_NAMES[item]} ->`,
      target: { name: "Penance Healer", kind: "npc" },
      command: { type: "interact", target: { kind: "healer", id: target.id, food: item } },
    },
  ];
}

function targetLines(game: Game, target: ClickTarget, takeMeatBelowWorms: boolean): TargetLines {
  switch (target.kind) {
    case "ground-items":
      return {
        actions: game.ground.at(target.tile).map((item) => ({
          action: "Take",
          target: { name: ITEM_NAMES[item.kind], kind: "item" },
          command: { type: "interact", target: { kind: "ground-item", tile: target.tile, item: item.kind } },
        })),
      };
    case "dispenser":
      return defenderDispenserLines();
    case "healer-dispenser":
      return healerDispenserLines(takeMeatBelowWorms);
    case "healer":
      return { actions: [] };
    case "trap":
      return { actions: fixOptions(game, target.trap) };
  }
}

function defenderDispenserLines(): TargetLines {
  const target = { name: "Defender item machine", kind: "object" } as const;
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
function healerDispenserLines(takeMeatBelowWorms: boolean): TargetLines {
  const target = { name: "Healer item machine", kind: "object" } as const;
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

function fixOptions(game: Game, name: TrapName): MenuOption[] {
  const trap = game.traps[name];
  if (!trap.needsRepair) {
    return [];
  }
  const object = trap.charges === 0 ? "Broken trap" : "Runner trap";
  return [
    {
      action: "Fix",
      target: { name: object, kind: "object" },
      command: { type: "interact", target: { kind: "trap", trap: name } },
    },
  ];
}
