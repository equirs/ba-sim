import type { GroundItem } from "../sim/ground-items";
import type { Game } from "../sim/game";
import { EGG_ITEMS, isEgg, isFood, type ItemKind } from "../sim/items";
import type { Player } from "../sim/player";
import type { Tile } from "../sim/tile";
import { ITEM_COLORS, PALETTE } from "./palette";
import type { TextRun } from "./runner-state";

// each kind's quarter of the tile as [column, row] from the north-west, so a stack of mixed food stays readable
export const QUARTERS: Record<ItemKind, readonly [number, number]> = {
  crackers: [0, 0],
  tofu: [1, 0],
  worms: [0, 1],
  "poisoned-tofu": [1, 0],
  "poisoned-worms": [0, 1],
  "poisoned-meat": [0, 0],
  "healer-horn": [1, 1],
  "red-egg": [1, 1],
  "green-egg": [1, 1],
  "blue-egg": [1, 1],
  "bullet-arrow": [1, 1],
  "field-arrow": [1, 1],
  "blunt-arrow": [1, 1],
  "barbed-arrow": [1, 1],
  "attacker-horn": [1, 1],
  "collector-horn": [1, 1],
  "collection-bag": [1, 1],
  vial: [1, 1],
  logs: [1, 1],
  hammer: [1, 1],
  horn: [1, 1],
  "3rd-age-bow": [1, 1],
  "venator-bow": [1, 1],
  "dark-bow": [1, 1],
  "magic-shortbow-i": [1, 1],
  "dragon-claws": [1, 1],
  "toxic-blowpipe": [1, 1],
  "void-ranger-helm": [1, 1],
  "void-melee-helm": [1, 1],
  "elite-void-top": [1, 1],
  "elite-void-robe": [1, 1],
  "void-knight-gloves": [1, 1],
  "amulet-of-rancour": [1, 1],
  "infernal-max-cape": [1, 1],
  "avernic-treads-max": [1, 1],
  "ultor-ring": [1, 1],
};

/** The egg counts shown over a tile. */
export interface EggLabel {
  readonly tile: Tile;
  readonly runs: readonly TextRun[];
}

export interface GroundStack {
  readonly kind: ItemKind;
  readonly tile: Tile;
  readonly count: number;
  /** The outline color for the food's quality, or null for items that aren't food. */
  readonly quality: string | null;
}

/** Groups ground items by tile and kind. */
export function groundStacks(items: readonly GroundItem[]): GroundStack[] {
  const stacks = new Map<string, GroundItem[]>();
  for (const item of items) {
    const key = `${item.tile.x},${item.tile.y},${item.kind}`;
    stacks.set(key, [...(stacks.get(key) ?? []), item]);
  }
  return [...stacks.values()].map((stack) => {
    const { kind, tile } = stack[0]!;
    return { kind, tile, count: stack.length, quality: qualityColor(stack) };
  });
}

// the cache prices that pick a pile's top model, where every other BA item costs 1 and none stack
const PRICES: Partial<Record<ItemKind, number>> = { "red-egg": 100, "green-egg": 100, "blue-egg": 100, logs: 4 };
/** The most models the client draws for a tile's ground items. */
export const PILE_MODELS = 3;

/**
 * Returns the stacks whose models the client draws, each with its place in its tile's pile, from stacks in the order
 * their oldest items landed. The top (0) is the priciest kind (the oldest of ties), then come the next two kinds (client
 * `ar.en`). The client paints the pile's models from the bottom up, so the top one covers the others where they overlap.
 */
export function pileLayers(stacks: readonly GroundStack[]): Map<GroundStack, number> {
  const tiles = new Map<string, GroundStack[]>();
  for (const stack of stacks) {
    const key = `${stack.tile.x},${stack.tile.y}`;
    tiles.set(key, [...(tiles.get(key) ?? []), stack]);
  }
  const price = ({ kind }: GroundStack) => PRICES[kind] ?? 1;
  return new Map(
    [...tiles.values()].flatMap((pile) => {
      const top = pile.reduce((best, stack) => (price(stack) > price(best) ? stack : best));
      const drawn = [top, ...pile.filter((stack) => stack !== top)].slice(0, PILE_MODELS);
      return drawn.map((stack, layer) => [stack, layer] as const);
    }),
  );
}

/** Returns a label for each tile with more than one egg: its counts in red, green, blue order, leaving out colors with none. */
export function eggLabels(items: readonly GroundItem[]): EggLabel[] {
  const tiles = new Map<string, GroundItem[]>();
  for (const item of items.filter(({ kind }) => isEgg(kind))) {
    const key = `${item.tile.x},${item.tile.y}`;
    tiles.set(key, [...(tiles.get(key) ?? []), item]);
  }
  return [...tiles.values()]
    .filter((eggs) => eggs.length > 1)
    .map((eggs) => ({ tile: eggs[0]!.tile, runs: eggRuns(eggs) }));
}

function eggRuns(eggs: readonly GroundItem[]): TextRun[] {
  return countRuns(EGG_ITEMS.map((egg) => eggs.filter(({ kind }) => kind === egg).length));
}

// counts by egg color, in EGG_ITEMS order, each in its egg's color and leaving out colors with none
function countRuns(counts: readonly number[]): TextRun[] {
  return EGG_ITEMS.flatMap((egg, i) => (counts[i]! > 0 ? [{ text: String(counts[i]), color: ITEM_COLORS[egg] }] : []));
}

/** Returns a label of the loaded eggs for each hopper, which all share one count, or none with no eggs loaded. */
export function hopperEggLabels(game: Game): EggLabel[] {
  const { cannon } = game;
  const runs = countRuns([cannon.count("red"), cannon.count("green"), cannon.count("blue")]);
  return runs.length === 0 ? [] : game.layout.eggHoppers.map((tile) => ({ tile, runs }));
}

/** Returns the floor items to draw for the player. Eggs are the collector's concern, though others can still click them. */
export function drawnGroundItems(game: Game, player: Player): readonly GroundItem[] {
  const items = game.ground.all();
  return seesEggs(game, player) ? items : items.filter(({ kind }) => !isEgg(kind));
}

/** Returns whether the player's role picks up eggs. */
export function seesEggs(game: Game, player: Player): boolean {
  return game.participants.find((seat) => seat.player === player)?.role === "collector";
}

function qualityColor(stack: readonly GroundItem[]): string | null {
  if (!isFood(stack[0]!.kind)) {
    return null;
  }
  const good = stack.filter((item) => item.good).length;
  if (good === stack.length) {
    return PALETTE.goodFood;
  }
  return good === 0 ? PALETTE.badFood : PALETTE.mixedFood;
}
