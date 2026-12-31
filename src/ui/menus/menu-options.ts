import type { ClickTarget } from "../../render/view";
import type { Command } from "../../sim/commands/commands";
import { isNpcSpell, spellName, type NpcSpell, type SelectedSpell } from "../../sim/commands/spells";
import type { ExamineKind } from "../../sim/commands/examines";
import type { Game } from "../../sim/game";
import { ITEM_NAMES, type ItemKind } from "../../sim/items/items";
import type { Player } from "../../sim/player/player";
import type { Tile } from "../../sim/tile";
import type { HealerInfoOptions } from "../../render/healer-info";
import { playerTarget } from "./player-menu";
import { targetLines, useOptions, type AttackOption, type TargetLines } from "../plugins/target-lines";

/** The action of the line that walks to the tile under the pointer. */
export const WALK_HERE = "Walk here";

/** What a menu option acts on, which the client colors by kind. */
export interface MenuTarget {
  readonly name: string;
  readonly kind: "item" | "object" | "npc" | "player" | "tile" | "spell";
  /** A color that replaces the kind's. */
  readonly color?: string;
  /** The target's health from 0 to 1, which colors a share of the name, or undefined if unknown. */
  readonly health?: number;
  /** Debug info after the name, each part in its own color. */
  readonly suffix?: readonly SuffixRun[];
}

export interface SuffixRun {
  readonly text: string;
  readonly color: string;
}

/** A menu line's words: what it does, and what to, if anything. */
export interface MenuText {
  readonly action: string;
  /** A color for the action that replaces the menu's, e.g. a plugin's highlight. */
  readonly actionColor?: string;
  /** The selected item's name, in the client's "Use item -> target" lines. */
  readonly using?: string;
  /** Whether what's used is a spell, which the client colors differently. */
  readonly usingSpell?: boolean;
  readonly target: MenuTarget | null;
}

export interface MenuOption extends MenuText {
  /** The command the option queues, or null for one only the interface acts on (e.g. Examine). */
  readonly command: Command | null;
  /** The inventory slot the option selects to use on something. */
  readonly useSlot?: number;
  /** The spell the option selects to cast on something. */
  readonly selectSpell?: SelectedSpell;
  /** What the option does in the interface alone (e.g. changing a filter). */
  readonly act?: () => void;
  /** The target an Examine line examines. */
  readonly examined?: ClickTarget;
}

export interface MenuContext {
  /** The inventory item selected to use on something, which limits the menu to its uses. */
  readonly selected?: ItemKind | null;
  /** The called egg, whose Take line takes its color. */
  readonly calledEgg?: ItemKind | null;
  /** The player whose menu it is, who lists only the floor items they see (e.g. not a teammate's fresh drop). */
  readonly viewer?: Player;
  /** Merges Take lines of one kind of item, e.g. "Take Red egg x 2". */
  readonly collapseGroundItems?: boolean;
  /** The healer info that lines on a healer show, or null to show only the name. */
  readonly healerInfo?: HealerInfoOptions | null;
  /** Where Attack goes on fighters and rangers. */
  readonly attackOption?: AttackOption;
  /** Returns whether the viewer's role operates the target. Other targets only offer their Examine lines. */
  readonly canOperate?: (target: ClickTarget) => boolean;
}

/** Returns the line as the menu writes it, e.g. "Take Crackers". */
export function menuLabel({ action, using, target }: MenuText): string {
  const words = using === undefined ? [action] : [action, using, "->"];
  const named = target === null ? [] : [target.name, ...(target.suffix ?? []).map(({ text }) => text)];
  return [...words, ...named].join(" ");
}

/** Returns the client's mouseover text for a selected spell with nothing to cast it on. */
export function selectedSpellText(spell: SelectedSpell): MenuText {
  return { ...selectedSpellLine(spell), target: null };
}

function selectedSpellLine(spell: SelectedSpell) {
  return { action: "Cast", using: spellName(spell), usingSpell: true };
}

/** Returns the line for casting the selected spell on the slot's item, if it holds one. */
export function castOptions(slots: readonly (ItemKind | null)[], slot: number, spell: SelectedSpell): MenuOption[] {
  const item = slots[slot];
  if (item === null || item === undefined || isNpcSpell(spell)) {
    return [];
  }
  const target = { name: ITEM_NAMES[item], kind: "item" } as const;
  return [{ ...selectedSpellLine(spell), target, command: { type: "alch", spell, slot } }];
}

/**
 * Returns the lines for casting the selected spell at the NPCs under the pointer. As with a selected item, there's no
 * walk, and a click off them cancels it.
 */
export function npcSpellOptions(
  game: Game,
  targets: readonly ClickTarget[],
  spell: NpcSpell,
  context: MenuContext = {},
): MenuOption[] {
  return targets.flatMap((target) => {
    if (target.kind !== "healer" && target.kind !== "runner" && target.kind !== "fighter" && target.kind !== "ranger") {
      return [];
    }
    const shown = targetLines(game, target, context).examines?.[0]?.target ?? null;
    const npc = { kind: target.kind, id: target.id };
    return [
      {
        ...selectedSpellLine(spell),
        target: shown,
        command: { type: "interact", target: { kind: "cast", spell, npc } },
      },
    ];
  });
}

/** Returns the client's mouseover text for a selected item with nothing to use it on. */
export function selectedItemText(item: ItemKind): MenuText {
  return { action: "Use", using: ITEM_NAMES[item], target: null };
}

/** Returns the mouseover text for the item or spell selected to use on something, or null when none is. */
export function selectionText(
  slots: readonly (ItemKind | null)[],
  selectedSlot: number | null,
  spell: SelectedSpell | null,
): MenuText | null {
  if (spell !== null) {
    return selectedSpellText(spell);
  }
  const item = selectedSlot === null ? null : (slots[selectedSlot] ?? null);
  return item === null ? null : selectedItemText(item);
}

/** Returns the line that examines a thing, shown with its own target where that differs (e.g. a healer's info). */
export function examineOption(kind: ExamineKind, name: string, shown: MenuTarget = { name, kind }): MenuOption {
  return { action: "Examine", target: shown, command: { type: "examine", kind, name } };
}

/**
 * Returns the right-click options for the targets under the pointer and the tile there, top first. The top option is
 * the left-click action. Walk here takes the name of the top player, as the client renames it for each player. With no
 * tile there (e.g. against the sky), it still keeps Examine off the left click, but goes nowhere.
 */
export function menuOptions(
  game: Game,
  targets: readonly ClickTarget[],
  t: Tile | null,
  context: MenuContext = {},
): MenuOption[] {
  const { selected = null } = context;
  if (selected !== null) {
    // the client offers no walk while an item is selected, and a click off a target cancels it
    return targets.flatMap((target) => useOptions(game, target, selected, context));
  }
  const lines = targets.map((target) => operableLines(game, target, context));
  const player = targets.find((target) => target.kind === "player");
  const walkTarget = player === undefined ? null : playerTarget(game, player.index);
  const walk: MenuOption = {
    action: WALK_HERE,
    target: walkTarget,
    command: t === null ? null : { type: "walk", target: t },
  };
  return [
    ...lines.flatMap(({ actions }) => actions),
    walk,
    ...lines.flatMap(({ examines = [], lowered = [] }, i) => [
      ...examines.map((examine) => ({ ...examine, examined: targets[i]! })),
      ...lowered,
    ]),
  ];
}

function operableLines(game: Game, target: ClickTarget, context: MenuContext): TargetLines {
  const lines = targetLines(game, target, context);
  return (context.canOperate?.(target) ?? true)
    ? lines
    : { actions: [], ...(lines.examines ? { examines: lines.examines } : {}) };
}
