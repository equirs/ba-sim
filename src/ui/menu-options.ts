import type { ClickTarget } from "../render/view";
import type { Command, TrapName } from "../sim/commands";
import type { Game } from "../sim/game";
import { ITEM_NAMES, type PoisonFood } from "../sim/items";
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
  readonly command: Command;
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
  selected: PoisonFood | null = null,
): MenuOption[] {
  const options = targets.flatMap((target) =>
    selected === null ? targetOptions(game, target) : useOptions(target, selected),
  );
  if (t !== null) {
    options.push({ action: "Walk here", target: null, command: { type: "walk", target: t } });
  }
  return options;
}

// a selected item's menu only lists what it can be used on
function useOptions(target: ClickTarget, food: PoisonFood): MenuOption[] {
  if (target.kind !== "healer") {
    return [];
  }
  return [
    {
      action: `Use ${ITEM_NAMES[food]} ->`,
      target: { name: "Penance Healer", kind: "npc" },
      command: { type: "interact", target: { kind: "healer", id: target.id, food } },
    },
  ];
}

function targetOptions(game: Game, target: ClickTarget): MenuOption[] {
  switch (target.kind) {
    case "ground-items":
      return game.ground.at(target.tile).map((item) => ({
        action: "Take",
        target: { name: ITEM_NAMES[item.kind], kind: "item" },
        command: { type: "interact", target: { kind: "ground-item", tile: target.tile, item: item.kind } },
      }));
    case "dispenser":
      return [
        {
          action: "Stock-Up",
          target: { name: "Defender item machine", kind: "object" },
          command: { type: "interact", target: { kind: "dispenser" } },
        },
      ];
    case "healer-dispenser":
      return healerDispenserOptions();
    case "healer":
      return [];
    case "trap":
      return fixOptions(game, target.trap);
  }
}

function healerDispenserOptions(): MenuOption[] {
  const target = { name: "Healer item machine", kind: "object" } as const;
  const take = (food: PoisonFood, action: string): MenuOption => ({
    action,
    target,
    command: { type: "interact", target: { kind: "healer-dispenser", take: food } },
  });
  return [
    { action: "Stock-Up", target, command: { type: "interact", target: { kind: "healer-dispenser" } } },
    take("poisoned-tofu", "Take-Tofu"),
    take("poisoned-worms", "Take-Worms"),
    take("poisoned-meat", "Take-Meat"),
  ];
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
