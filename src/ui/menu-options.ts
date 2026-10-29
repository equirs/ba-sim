import { DEFENDER_DISPENSER_OBJECT } from "../sim/arena-layout";
import type { Command, TrapName } from "../sim/commands";
import type { Game } from "../sim/game";
import { ITEM_NAMES } from "../sim/items";
import { sameTile, type Tile } from "../sim/tile";

/** What a menu option acts on, which the client colors by kind. */
export interface MenuTarget {
  readonly name: string;
  readonly kind: "item" | "object";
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

/** Returns the right-click options for a tile, top first. The top option is the left-click action. */
export function menuOptions(game: Game, t: Tile): MenuOption[] {
  const options: MenuOption[] = game.ground.at(t).map((item) => ({
    action: "Take",
    target: { name: ITEM_NAMES[item.kind], kind: "item" },
    command: { type: "interact", target: { kind: "ground-item", tile: t, item: item.kind } },
  }));
  if (sameTile(t, DEFENDER_DISPENSER_OBJECT)) {
    options.push({
      action: "Stock-Up",
      target: { name: "Defender item machine", kind: "object" },
      command: { type: "interact", target: { kind: "dispenser" } },
    });
  }
  for (const name of ["east", "west"] as const) {
    const fix = fixOption(game, name, t);
    if (fix !== null) {
      options.push(fix);
    }
  }
  options.push({ action: "Walk here", target: null, command: { type: "walk", target: t } });
  return options;
}

function fixOption(game: Game, name: TrapName, t: Tile): MenuOption | null {
  const trap = game.traps[name];
  if (!sameTile(t, trap.tile) || !trap.needsRepair) {
    return null;
  }
  const object = trap.charges === 0 ? "Broken trap" : "Runner trap";
  return { action: "Fix", target: { name: object, kind: "object" }, command: { type: "interact", target: { kind: "trap", trap: name } } };
}
