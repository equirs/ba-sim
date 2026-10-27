import { DEFENDER_DISPENSER_OBJECT } from "../sim/arena-layout";
import type { Command, TrapName } from "../sim/commands";
import type { Game } from "../sim/game";
import { ITEM_NAMES } from "../sim/items";
import { sameTile, type Tile } from "../sim/tile";

export interface MenuOption {
  readonly label: string;
  readonly command: Command;
}

/** Returns the right-click options for a tile, top first. The top option is the left-click action. */
export function menuOptions(game: Game, t: Tile): MenuOption[] {
  const options: MenuOption[] = game.ground.at(t).map((item) => ({
    label: `Take ${ITEM_NAMES[item.kind]}`,
    command: { type: "interact", target: { kind: "ground-item", tile: t, item: item.kind } },
  }));
  if (sameTile(t, DEFENDER_DISPENSER_OBJECT)) {
    options.push({ label: "Stock-Up Defender item machine", command: { type: "interact", target: { kind: "dispenser" } } });
  }
  for (const name of ["east", "west"] as const) {
    const fix = fixOption(game, name, t);
    if (fix !== null) {
      options.push(fix);
    }
  }
  options.push({ label: "Walk here", command: { type: "walk", target: t } });
  return options;
}

function fixOption(game: Game, name: TrapName, t: Tile): MenuOption | null {
  const trap = game.traps[name];
  if (!sameTile(t, trap.tile) || !trap.needsRepair) {
    return null;
  }
  const label = trap.charges === 0 ? "Fix Broken trap" : "Fix Runner trap";
  return { label, command: { type: "interact", target: { kind: "trap", trap: name } } };
}
