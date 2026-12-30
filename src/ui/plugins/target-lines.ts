import type { ClickTarget, NpcAttackOptions } from "../../render/view";
import type { Target as InteractTarget, SceneObject, TrapName, UseOn } from "../../sim/commands/commands";
import { sceneryAt } from "../../sim/map/scenery";
import type { Game } from "../../sim/game";
import { ITEM_MACHINES } from "../../sim/commands/item-machines";
import { isPoisonFood, ITEM_NAMES, type ItemKind } from "../../sim/items/items";
import type { Tile } from "../../sim/tile";
import {
  DEFENDER_MACHINE,
  defenderDispenserLines,
  HEALER_MACHINE,
  healerDispenserLines,
} from "../menus/dispenser-menu";
import { HEALER, healerTarget } from "../menus/healer-menu";
import { playerTarget } from "../menus/player-menu";
import { levelSuffix } from "../combat-level";
import { combatLevel, type CombatKind } from "../../sim/penance/combat-npcs/combat-npc";
import { examineOption, type MenuContext, type MenuOption, type MenuTarget } from "../menus/menu-options";

/**
 * A target's lines by where the client sorts them: above Walk here, then below it. Options the client deprioritizes
 * (e.g. Take-Meat) sort below the target's Examine.
 */
export interface TargetLines {
  readonly actions: readonly MenuOption[];
  readonly examines?: readonly MenuOption[];
  readonly lowered?: readonly MenuOption[];
}

/** Where the NPC Attack option goes, as the client's game setting places it. */
export type AttackOption = Exclude<NpcAttackOptions, "role">;

const RUNNER = "Penance Runner";
const LAUNCHER = "Egg launcher";
const HOPPER = "Egg hopper";
const CONVERTER = "Collector Converter";
const ATTACKER_MACHINE = ITEM_MACHINES["attacker-dispenser"].name;

// the server's player options, in the client's order: both sort below Walk here
const PLAYER_OPTIONS = ["Follow", "Trade with"];

type Machine = Extract<
  ClickTarget,
  {
    kind: "dispenser" | "healer-dispenser" | "trap" | "launcher" | "hopper" | "converter" | "attacker-dispenser";
  }
>;

const MACHINES: ReadonlySet<ClickTarget["kind"]> = new Set<Machine["kind"]>([
  "dispenser",
  "healer-dispenser",
  "trap",
  "launcher",
  "hopper",
  "converter",
  "attacker-dispenser",
]);

const isMachine = (target: ClickTarget): target is Machine => MACHINES.has(target.kind);

/** Returns the lines for a target with no item selected. */
export function targetLines(game: Game, target: ClickTarget, context: MenuContext): TargetLines {
  if (isMachine(target)) {
    return machineLines(game, target);
  }
  switch (target.kind) {
    case "ground-items":
      return takeLines(game, target.tile, context);
    case "fighter":
    case "ranger":
      return combatLines(game, target, context.attackOption ?? "left-click");
    case "healer":
      return { actions: [], examines: [examineOption("npc", HEALER, healerShown(game, target.id, context))] };
    case "runner":
      return { actions: [], examines: [examineOption("npc", RUNNER)] };
    case "launcher-npc":
      return { actions: [], examines: [examineOption("npc", LAUNCHER)] };
    case "player": {
      const shown = playerTarget(game, target.index);
      return { actions: [], lowered: PLAYER_OPTIONS.map((action) => ({ action, target: shown, command: null })) };
    }
    case "object":
      return sceneryLines(game, target);
  }
}

// the scenery's ops, which the sim knows only on scenery it lists for the arena
function sceneryLines(game: Game, target: SceneObject): TargetLines {
  const scenery = sceneryAt(game.layout.scenery, target.tile);
  const ops = scenery?.id === target.id ? scenery.ops : [];
  const actions = ops.map((op) => ({
    action: op,
    target: { name: target.name, kind: "object" as const },
    command: { type: "interact" as const, target: { kind: "scenery" as const, tile: target.tile, op } },
  }));
  return { actions, examines: [examineOption("object", target.name)] };
}

function machineLines(game: Game, target: Machine): TargetLines {
  const object = (action: string, name: string, command: InteractTarget): TargetLines => ({
    actions: [{ action, target: { name, kind: "object" }, command: { type: "interact", target: command } }],
    examines: [examineOption("object", name)],
  });
  switch (target.kind) {
    case "dispenser":
      return defenderDispenserLines();
    case "healer-dispenser":
      return healerDispenserLines();
    case "trap":
      return trapLines(game, target.trap);
    case "launcher":
      return object("Shoot", LAUNCHER, target);
    case "hopper":
      return object("Load", HOPPER, target);
    case "converter":
      return object("Convert", CONVERTER, target);
    case "attacker-dispenser":
      return object("Take-Arrows", ATTACKER_MACHINE, target);
  }
}

/** Returns a line for each thing the target holds that the item can be used on. */
export function useOptions(game: Game, target: ClickTarget, item: ItemKind, context: MenuContext): MenuOption[] {
  const line = (on: UseOn, shown: MenuTarget): MenuOption => ({
    action: "Use",
    using: ITEM_NAMES[item],
    target: shown,
    command: {
      type: "interact",
      target:
        on.kind === "healer" && isPoisonFood(item)
          ? { kind: "healer", id: on.id, food: item }
          : { kind: "use", item, on },
    },
  });
  if (target.kind === "launcher-npc") {
    return [];
  }
  if (target.kind !== "ground-items") {
    return [line(target, shownTarget(game, target, context))];
  }
  return game.ground
    .at(target.tile)
    .map((stack) =>
      line(
        { kind: "ground-item", tile: target.tile, item: stack.kind },
        { name: ITEM_NAMES[stack.kind], kind: "item" },
      ),
    );
}

type Named = Exclude<UseOn["kind"], "ground-item" | "trap" | "healer" | "player" | "object" | CombatKind>;

// the targets whose menu lines always show the same name
const NAMED: Readonly<Record<Named, MenuTarget>> = {
  dispenser: { name: DEFENDER_MACHINE, kind: "object" },
  "healer-dispenser": { name: HEALER_MACHINE, kind: "object" },
  "attacker-dispenser": { name: ATTACKER_MACHINE, kind: "object" },
  hopper: { name: HOPPER, kind: "object" },
  converter: { name: CONVERTER, kind: "object" },
  launcher: { name: LAUNCHER, kind: "object" },
  runner: { name: RUNNER, kind: "npc" },
};
const COMBAT_NAMES: Readonly<Record<CombatKind, string>> = { fighter: "Penance Fighter", ranger: "Penance Ranger" };

// the name a target goes by in its menu lines
function shownTarget(game: Game, target: Exclude<UseOn, { kind: "ground-item" }>, context: MenuContext): MenuTarget {
  switch (target.kind) {
    case "trap":
      return { name: trapName(game, target.trap), kind: "object" };
    case "healer":
      return healerShown(game, target.id, context);
    case "player":
      return playerTarget(game, target.index);
    case "object":
      return { name: target.name, kind: "object" };
    case "fighter":
    case "ranger":
      return combatTarget(game, target.kind);
    default:
      return NAMED[target.kind];
  }
}

function healerShown(game: Game, id: number, context: MenuContext): MenuTarget {
  return healerTarget(game, id, context.healerInfo ?? null);
}

// a fighter or ranger, with the wave's combat level after its name
function combatTarget(game: Game, kind: CombatKind): MenuTarget {
  return { name: COMBAT_NAMES[kind], kind: "npc", suffix: levelSuffix(combatLevel(kind, game.options.wave)) };
}

// "Right-click" Attack is deprioritized, so it sorts below Examine
function combatLines(game: Game, target: Extract<ClickTarget, { kind: CombatKind }>, place: AttackOption): TargetLines {
  const shown = combatTarget(game, target.kind);
  const attack: MenuOption = {
    action: "Attack",
    target: shown,
    command: { type: "interact", target: { kind: "attack", npc: target.kind, id: target.id } },
  };
  return {
    actions: place === "left-click" ? [attack] : [],
    examines: [examineOption("npc", shown.name, shown)],
    lowered: place === "right-click" ? [attack] : [],
  };
}

// the colors BA Minigame's menu highlight gives each egg
const EGG_MENU_COLORS: Partial<Record<ItemKind, string>> = {
  "red-egg": "#ff2323",
  "green-egg": "#00ff00",
  "blue-egg": "#3c7cf0",
};

// Ground Items' collapsing merges the Examine lines along with the Take lines
function takeLines(game: Game, at: Tile, context: MenuContext): TargetLines {
  const { calledEgg = null, collapseGroundItems = false, viewer } = context;
  const items = viewer === undefined ? game.ground.at(at) : game.ground.seenAt(at, viewer, game.ticks);
  const shown = collapseGroundItems
    ? items.filter((item, i) => items.findIndex(({ kind }) => kind === item.kind) === i)
    : items;
  const label = (kind: ItemKind) => {
    const count = items.filter((item) => item.kind === kind).length;
    return collapseGroundItems && count > 1 ? `${ITEM_NAMES[kind]} x ${count}` : ITEM_NAMES[kind];
  };
  const actions = shown.map(({ kind }): MenuOption => {
    const color = kind === calledEgg ? EGG_MENU_COLORS[kind] : undefined;
    return {
      action: "Take",
      target: { name: label(kind), kind: "item", ...(color === undefined ? {} : { color }) },
      command: { type: "interact", target: { kind: "ground-item", tile: at, item: kind } },
    };
  });
  const examines = shown.map(({ kind }) =>
    examineOption("item", ITEM_NAMES[kind], { name: label(kind), kind: "item" }),
  );
  return { actions, examines };
}

function trapLines(game: Game, name: TrapName): TargetLines {
  const target = { name: trapName(game, name), kind: "object" } as const;
  const fix: MenuOption = {
    action: "Fix",
    target,
    command: { type: "interact", target: { kind: "trap", trap: name } },
  };
  return {
    actions: game.traps[name].needsRepair ? [fix] : [],
    examines: [examineOption("object", target.name)],
  };
}

function trapName(game: Game, name: TrapName): string {
  return game.traps[name].charges === 0 ? "Broken trap" : "Runner trap";
}
