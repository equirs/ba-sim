import type { GameOptions } from "../game-options";

export const MAX_ROLE_LEVEL = 5;

const LEVEL_OPTIONS = {
  attacker: "attackerLevel",
  collector: "collectorLevel",
  defender: "defenderLevel",
  healer: "healerLevel",
} as const;

export type LevelOptions = Partial<Pick<GameOptions, (typeof LEVEL_OPTIONS)[keyof typeof LEVEL_OPTIONS]>>;

/** Returns the role's level, which is the highest unless the options set it. */
export function roleLevel(options: LevelOptions, role: keyof typeof LEVEL_OPTIONS): number {
  return options[LEVEL_OPTIONS[role]] ?? MAX_ROLE_LEVEL;
}
