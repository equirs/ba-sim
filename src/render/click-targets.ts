import { DEFENDER_DISPENSER_OBJECT, HEALER_DISPENSER_OBJECT } from "../sim/arena-layout";
import type { Target } from "../sim/commands";
import type { Game } from "../sim/game";
import type { Healer } from "../sim/healers/healer";
import { sameTile, type Tile } from "../sim/tile";
import type { ClickTarget } from "./view";

/** Returns the targets on a tile, for views that pick by tile rather than by model. */
export function tileTargets(game: Game, t: Tile): ClickTarget[] {
  const targets: ClickTarget[] = healerStackOrder(game).flatMap((healer) =>
    sameTile(t, healer.position) ? [{ kind: "healer", id: healer.id } as const] : [],
  );
  if (game.ground.at(t).length > 0) {
    targets.push({ kind: "ground-items", tile: t });
  }
  if (sameTile(t, DEFENDER_DISPENSER_OBJECT)) {
    targets.push({ kind: "dispenser" });
  }
  if (sameTile(t, HEALER_DISPENSER_OBJECT)) {
    targets.push({ kind: "healer-dispenser" });
  }
  for (const trap of ["east", "west"] as const) {
    if (sameTile(t, game.traps[trap].tile)) {
      targets.push({ kind: "trap", trap });
    }
  }
  return targets;
}

/** Returns the click target that operates a command's target, e.g. the pile holding a ground item. */
export function clickTargetOf(target: Target): ClickTarget {
  switch (target.kind) {
    case "ground-item":
      return { kind: "ground-items", tile: target.tile };
    case "dispenser":
      return { kind: "dispenser" };
    case "healer-dispenser":
      return { kind: "healer-dispenser" };
    case "healer":
      return { kind: "healer", id: target.id };
    default:
      return target;
  }
}

/**
 * Returns the living healers in menu order for a stack. A moving stack lists the last drawn first (e.g. 4, 3, 2, 1), and
 * a still one lists the first drawn first, then the rest from the last (e.g. 1, 4, 3, 2).
 */
export function healerStackOrder(game: Game): Healer[] {
  const healers = game.healerView.order.filter((healer) => !healer.dying);
  const reversed = [...healers].reverse();
  const still = healers.length > 0 && healers.every((healer) => sameTile(healer.position, healer.previousPosition));
  return still ? [healers[0]!, ...reversed.slice(0, -1)] : reversed;
}
