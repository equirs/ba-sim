import type { GroundItem } from "../../sim/items/ground-items";
import type { Game } from "../../sim/game";
import { isEgg, type ItemKind } from "../../sim/items/items";
import type { Player } from "../../sim/player/player";
import type { Tile } from "../../sim/tile";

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
  "vial-1": [1, 1],
  "vial-2": [1, 1],
  "vial-3": [1, 1],
  "vial-4": [1, 1],
  logs: [1, 1],
  hammer: [1, 1],
  horn: [1, 1],
  "3rd-age-bow": [1, 1],
  "venator-bow": [1, 1],
  "dark-bow": [1, 1],
  "magic-shortbow-i": [1, 1],
  "dragon-claws": [1, 1],
  "burning-claws": [1, 1],
  "toxic-blowpipe": [1, 1],
  "scorching-bow": [1, 1],
  "void-ranger-helm": [1, 1],
  "void-melee-helm": [1, 1],
  "elite-void-top": [1, 1],
  "elite-void-robe": [1, 1],
  "void-knight-gloves": [1, 1],
  "necklace-of-rupture": [1, 1],
  "kebbit-claws": [1, 1],
  "black-dhide-vambraces": [1, 1],
  tinderbox: [1, 1],
  "jogre-bones": [1, 1],
  "scrawled-note": [1, 1],
  "translated-note": [1, 1],
  "stone-tablet": [1, 1],
  "locator-orb": [1, 1],
  "amulet-of-rancour": [1, 1],
  "infernal-max-cape": [1, 1],
  "avernic-treads-max": [1, 1],
  "ultor-ring": [1, 1],
  "ferocious-gloves": [1, 1],
  "amulet-of-torture": [1, 1],
  "necklace-of-anguish": [1, 1],
  "fire-max-cape": [1, 1],
  "dizanas-max-cape": [1, 1],
  "primordial-boots": [1, 1],
  "pegasian-boots": [1, 1],
  "venator-ring": [1, 1],
  "void-knight-top": [1, 1],
  "void-knight-robe": [1, 1],
  "amulet-of-fury": [1, 1],
  "avas-assembler": [1, 1],
  "dragon-boots": [1, 1],
  "ranger-boots": [1, 1],
  "archers-ring-i": [1, 1],
  "berserker-ring-i": [1, 1],
  "achievement-cape": [1, 1],
  "cooking-cape": [1, 1],
  "smithing-cape": [1, 1],
  "woodcutting-cape": [1, 1],
  "strength-cape": [1, 1],
  "herblore-cape": [1, 1],
  "ranging-cape": [1, 1],
  "magic-cape": [1, 1],
  "crafting-cape": [1, 1],
  "construction-cape": [1, 1],
  "prayer-cape": [1, 1],
  "agility-cape": [1, 1],
  "shrink-me-quick": [1, 1],
  "nuffs-certificate": [1, 1],
  "book-of-egg": [1, 1],
  "commorb-v2": [1, 1],
  "pet-rock": [1, 1],
  "mind-shield": [1, 1],
  "elemental-shield": [1, 1],
  "divine-super-combat-4": [1, 1],
  "divine-super-combat-3": [1, 1],
  "divine-super-combat-2": [1, 1],
  "divine-super-combat-1": [1, 1],
  "divine-ranging-4": [1, 1],
  "divine-ranging-3": [1, 1],
  "divine-ranging-2": [1, 1],
  "divine-ranging-1": [1, 1],
  "empty-vial": [1, 1],
  "ba-scroll": [1, 1],
  "explorers-ring-4": [1, 1],
  "imcando-hammer": [1, 1],
};

export interface GroundStack {
  readonly kind: ItemKind;
  readonly tile: Tile;
  readonly count: number;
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
    return { kind, tile, count: stack.length };
  });
}

// the cache prices that pick a pile's top model, where every other BA item costs 1 and none stack
const PRICES: Partial<Record<ItemKind, number>> = { "red-egg": 100, "green-egg": 100, "blue-egg": 100, logs: 4 };
/** The most models the client draws for a tile's ground items. */
export const PILE_MODELS = 3;

/**
 * Returns the stacks whose models the client draws, each with its place in its tile's pile, from stacks in the order
 * their oldest items landed. The top (0) is the priciest kind (the oldest of ties), then come the next two kinds. The
 * client paints the pile's models from the bottom up, so the top one covers the others where they overlap.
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

/** Returns the floor items to draw for the player. Eggs are the collector's concern, though others can still click them. */
export function drawnGroundItems(game: Game, player: Player): readonly GroundItem[] {
  const items = game.ground.seenBy(player, game.ticks);
  return seesEggs(game, player) ? items : items.filter(({ kind }) => !isEgg(kind));
}

/** Returns whether the player's role picks up eggs. */
export function seesEggs(game: Game, player: Player): boolean {
  return game.participants.find((seat) => seat.player === player)?.role === "collector";
}
