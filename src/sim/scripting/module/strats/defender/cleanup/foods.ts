import type { DefenderApi, Food, Tile } from "../../../core/api";

export const FOODS: readonly Food[] = ["tofu", "crackers", "worms"];

export function foodsAt(d: DefenderApi, at: Tile, food: Food): number {
  return d.game.groundAt(at).filter(({ kind }) => kind === food).length;
}
