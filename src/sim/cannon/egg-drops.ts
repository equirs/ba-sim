import type { Game } from "../game";
import type { GroundItem } from "../items/ground-items";
import { type EggItem } from "../items/items";
import { sameTile, tile, type Tile } from "../tile";

type EggOffset = readonly [EggItem, number, number];
const RED = "red-egg";
const GREEN = "green-egg";
const BLUE = "blue-egg";
// every logged drop is one of these shapes, about a third of the time each (36, 34 and 33 of 103 clean drops)
const SHAPES: readonly (readonly EggOffset[])[] = [
  [
    [BLUE, 0, 0],
    [BLUE, 0, 1],
    [GREEN, 0, -1],
    [GREEN, 1, 0],
    [RED, -1, -1],
    [RED, -1, 0],
  ],
  [
    [BLUE, -1, 1],
    [BLUE, 1, -1],
    [GREEN, -1, 0],
    [GREEN, 0, -1],
    [RED, 0, 0],
    [RED, 1, 1],
  ],
  [
    [BLUE, -1, 0],
    [BLUE, 1, -1],
    [GREEN, 0, 0],
    [GREEN, 0, 1],
    [RED, 0, -1],
    [RED, 1, 1],
  ],
];
// logged egg groups vanish exactly this long after the drop. A scene reload removes and re-adds eggs, so shorter
// logged lives are reloads
const EGG_LIFETIME_TICKS = 199;

// eggs rarely land on a trap's tile, though players can walk there (8 of 5970 logged eggs on the east trap)
function isBlocked(game: Game, spot: Tile): boolean {
  return !game.map.isWalkable(spot) || Object.values(game.traps).some((trap) => sameTile(trap.tile, spot));
}

/** The penance's eggs on the floor. */
export class EggDrops {
  private drops: { readonly item: GroundItem; readonly expiresOn: number }[] = [];

  /** Drops 6 eggs around a dead penance. An egg whose tile is blocked falls on the penance's own tile. */
  drop(game: Game, at: Tile): void {
    const shape = SHAPES[game.eggRng.nextInt(SHAPES.length)]!;
    for (const [kind, dx, dy] of shape) {
      const spot = tile(at.x + dx, at.y + dy);
      const item = { kind, tile: isBlocked(game, spot) ? at : spot, good: false };
      game.ground.add(item);
      this.drops.push({ item, expiresOn: game.ticks + EGG_LIFETIME_TICKS });
    }
  }

  /** Drops the eggs of runners and healers leaving this tick, and removes eggs whose time on the floor is up. */
  tickDepartures(game: Game): void {
    if (game.options.spawnCombatNpcs === true) {
      const npcs = [...game.runners.list, ...game.healers.list];
      npcs.filter((npc) => npc.dying && npc.despawnIn === 0).forEach((npc) => this.drop(game, npc.position));
    }
    const expired = this.drops.filter(({ expiresOn }) => expiresOn <= game.ticks);
    expired.forEach(({ item }) => game.ground.remove(item));
    this.drops = this.drops.filter(({ expiresOn }) => expiresOn > game.ticks);
  }
}
