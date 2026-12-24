import { EGG_COLORS } from "../../sim/cannon/cannon";
import type { Game } from "../../sim/game";
import type { GroundItem } from "../../sim/items/ground-items";
import { EGG_ITEMS, isEgg, isFood, type EggItem, type ItemKind } from "../../sim/items/items";
import type { Player } from "../../sim/player/player";
import type { Tile } from "../../sim/tile";
import { ITEM_COLORS, PALETTE } from "../palette";
import type { DisplayOptions } from "../view";
import type { TextRun } from "../text-run";

/** The item counts shown over a tile. */
export interface CountLabel {
  readonly tile: Tile;
  readonly runs: readonly TextRun[];
}

/** The Ground Items plugin's label toggles. */
export type CountLabelOptions = Pick<
  DisplayOptions,
  "labelGroundItems" | "labelDefenderFood" | "labelCollectorEggs" | "labelSingleItems"
>;

/** The tile labels a player sees, and which kinds of items get their own count. */
export interface TileLabels {
  readonly labels: readonly CountLabel[];
  /** Returns whether a stack of the kind shows its count. */
  readonly countsKind: (kind: ItemKind) => boolean;
}

/** Returns the food or egg labels the player sees, for the role they play. */
export function tileLabels(game: Game, player: Player, options: CountLabelOptions): TileLabels {
  const role = game.roleOf(player);
  const items = game.ground.seenBy(player, game.ticks);
  const singles = options.labelSingleItems;
  // eggs, and the defender's food, have only their tile labels
  const countsKind = (kind: ItemKind) =>
    options.labelGroundItems && !isEgg(kind) && !(role === "defender" && isFood(kind));
  if (role === "defender" && options.labelDefenderFood) {
    return { labels: foodLabels(items, singles), countsKind };
  }
  const eggs = role === "collector" && options.labelCollectorEggs;
  return { labels: eggs ? eggLabels(items, singles) : [], countsKind };
}

/** Returns each tile's egg counts in red, green, blue order, leaving out colors with none. */
export function eggLabels(items: readonly GroundItem[], singles = false): CountLabel[] {
  return byTile(
    items.filter(({ kind }) => isEgg(kind)),
    singles,
  ).map((eggs) => ({
    tile: eggs[0]!.tile,
    runs: countRuns(EGG_ITEMS.map((egg) => eggs.filter(({ kind }) => kind === egg).length)),
  }));
}

/** Returns each tile's count of good food in green, then bad food in red, leaving out a count of none. */
export function foodLabels(items: readonly GroundItem[], singles = false): CountLabel[] {
  return byTile(
    items.filter(({ kind }) => isFood(kind)),
    singles,
  ).map((food) => {
    const good = food.filter((item) => item.good).length;
    const counts = [
      { count: good, color: PALETTE.goodFood },
      { count: food.length - good, color: PALETTE.badFood },
    ];
    return { tile: food[0]!.tile, runs: counts.filter(({ count }) => count > 0).map(run) };
  });
}

/** Returns a label of the loaded eggs for each hopper, which all share one count, or none with no eggs loaded. */
export function hopperEggLabels(game: Game, viewer: Player | null): CountLabel[] {
  const runs = countRuns(EGG_COLORS.map((color) => game.cannon.countSeenBy(viewer, color, game.ticks)));
  return runs.length === 0 ? [] : game.layout.eggHoppers.map((tile) => ({ tile, runs }));
}

// the items on each tile, leaving out tiles with a single item unless asked
function byTile(items: readonly GroundItem[], singles: boolean): GroundItem[][] {
  const tiles = new Map<string, GroundItem[]>();
  for (const item of items) {
    const key = `${item.tile.x},${item.tile.y}`;
    tiles.set(key, [...(tiles.get(key) ?? []), item]);
  }
  return [...tiles.values()].filter((stack) => singles || stack.length > 1);
}

/**
 * Returns the counts of the eggs in a collection bag, in red, green, blue order and spaced apart, leaving out colors
 * with none.
 */
export function bagEggRuns(bag: readonly EggItem[]): TextRun[] {
  const runs = countRuns(EGG_ITEMS.map((egg) => bag.filter((kind) => kind === egg).length));
  return runs.map((run, i) => (i === runs.length - 1 ? run : { ...run, text: `${run.text} ` }));
}

// counts by egg color, in EGG_ITEMS order, each in its egg's color and leaving out colors with none
function countRuns(counts: readonly number[]): TextRun[] {
  return EGG_ITEMS.flatMap((egg, i) => (counts[i]! > 0 ? [run({ count: counts[i]!, color: ITEM_COLORS[egg] })] : []));
}

function run({ count, color }: { readonly count: number; readonly color: string }): TextRun {
  return { text: String(count), color };
}
