import type { Tile } from "../core/api";
import { tile } from "../core/tile";
import {
  DISTRACTION_FOOD,
  EAST_OF_TRAP,
  EAST_TRAP,
  HENKE_MAINSTACK,
  NORTH_EAST_OF_TRAP,
  NORTH_OF_TRAP,
  NORTH_WEST_OF_TRAP,
  SHIR_MAINSTACK,
  SOUTH_EAST_OF_TRAP,
  SOUTH_OF_TRAP,
  SOUTH_WEST_OF_TRAP,
  TWO_EAST_OF_TRAP,
  WEST_OF_TRAP,
} from "../tiles";

// Where each preset's def drops food, likeliest first, for teammates who can't see it.

export const W1_STANDARD_FOODS: readonly Tile[] = [EAST_TRAP, SHIR_MAINSTACK];
export const W2_EGGLESS_FOODS: readonly Tile[] = [NORTH_WEST_OF_TRAP];
export const W2_EARLIES_FOODS: readonly Tile[] = [
  NORTH_WEST_OF_TRAP,
  WEST_OF_TRAP,
  EAST_TRAP,
  tile(32, 44),
  tile(36, 43),
];
export const W3_EGGLESS_FOODS: readonly Tile[] = [NORTH_WEST_OF_TRAP, SOUTH_WEST_OF_TRAP];
export const W3_EARLIES_FOODS: readonly Tile[] = [
  NORTH_OF_TRAP,
  NORTH_WEST_OF_TRAP,
  WEST_OF_TRAP,
  tile(40, 38),
  tile(32, 44),
  NORTH_EAST_OF_TRAP,
  tile(40, 43),
];
export const W4_STANDARD_FOODS: readonly Tile[] = [NORTH_WEST_OF_TRAP, HENKE_MAINSTACK];
export const W5_54S_FOODS: readonly Tile[] = [
  NORTH_OF_TRAP,
  WEST_OF_TRAP,
  tile(45, 38),
  SHIR_MAINSTACK,
  HENKE_MAINSTACK,
];
export const W5_YOLO_FOODS: readonly Tile[] = [NORTH_EAST_OF_TRAP, NORTH_OF_TRAP, tile(43, 37), tile(36, 45)];
export const W5_CAPE_FOODS: readonly Tile[] = [
  NORTH_OF_TRAP,
  tile(46, 36),
  tile(45, 38),
  tile(34, 37),
  HENKE_MAINSTACK,
];
export const W6_60S_FOODS: readonly Tile[] = [
  NORTH_OF_TRAP,
  EAST_OF_TRAP,
  tile(45, 38),
  SHIR_MAINSTACK,
  HENKE_MAINSTACK,
];
export const W6_57S_FOODS: readonly Tile[] = [
  tile(46, 38),
  NORTH_WEST_OF_TRAP,
  EAST_OF_TRAP,
  TWO_EAST_OF_TRAP,
  tile(34, 37),
  HENKE_MAINSTACK,
  WEST_OF_TRAP,
];
export const W7_REG_FOODS: readonly Tile[] = [
  NORTH_OF_TRAP,
  tile(46, 38),
  tile(41, 39),
  tile(44, 41),
  DISTRACTION_FOOD,
  HENKE_MAINSTACK,
];
export const W7_X_FOODS: readonly Tile[] = [
  tile(46, 36),
  NORTH_OF_TRAP,
  tile(46, 39),
  tile(47, 39),
  tile(34, 37),
  HENKE_MAINSTACK,
];
export const W8_NO_X_FOODS: readonly Tile[] = [...W7_REG_FOODS, SHIR_MAINSTACK];
export const W8_X_FOODS: readonly Tile[] = [
  NORTH_OF_TRAP,
  tile(46, 40),
  tile(45, 36),
  tile(45, 39),
  tile(41, 38),
  HENKE_MAINSTACK,
  tile(46, 41),
];
export const W9_STANDARD_FOODS: readonly Tile[] = [NORTH_OF_TRAP, DISTRACTION_FOOD, SHIR_MAINSTACK, HENKE_MAINSTACK];
export const W9_BLUE_FOODS: readonly Tile[] = [
  EAST_OF_TRAP,
  tile(46, 38),
  TWO_EAST_OF_TRAP,
  NORTH_WEST_OF_TRAP,
  NORTH_OF_TRAP,
  HENKE_MAINSTACK,
];
export const W10_REG_FOODS: readonly Tile[] = [
  SOUTH_OF_TRAP,
  tile(36, 43),
  tile(39, 40),
  tile(40, 45),
  NORTH_WEST_OF_TRAP,
];
export const W10_X_69S_FOODS: readonly Tile[] = [
  SOUTH_EAST_OF_TRAP,
  tile(36, 43),
  tile(39, 40),
  NORTH_WEST_OF_TRAP,
  tile(37, 43),
  tile(40, 45),
];
export const W10_X_66S_FOODS: readonly Tile[] = [
  SOUTH_EAST_OF_TRAP,
  tile(39, 43),
  SOUTH_WEST_OF_TRAP,
  tile(43, 38),
  tile(39, 40),
  NORTH_WEST_OF_TRAP,
];
