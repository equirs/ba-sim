import { DEFENDER_DISPENSER_OBJECT } from "../sim/arena-layout";
import type { Game } from "../sim/game";
import { sameTile, type Tile } from "../sim/tile";
import type { ClickTarget } from "./view";

/** Returns the targets on a tile, for views that pick by tile rather than by model. */
export function tileTargets(game: Game, t: Tile): ClickTarget[] {
  const targets: ClickTarget[] = [];
  if (game.ground.at(t).length > 0) {
    targets.push({ kind: "ground-items", tile: t });
  }
  if (sameTile(t, DEFENDER_DISPENSER_OBJECT)) {
    targets.push({ kind: "dispenser" });
  }
  for (const trap of ["east", "west"] as const) {
    if (sameTile(t, game.traps[trap].tile)) {
      targets.push({ kind: "trap", trap });
    }
  }
  return targets;
}
