import type { GameOptions } from "../game-options";
import { roleLevel } from "../player/role-level";

/** How many eggs survive the converter: by the collector's level, all of them or none. */
export type EggConversion = "level" | "always" | "never";

// each from level 1 to 5
const BAG_CAPACITIES = [2, 4, 6, 7, 8] as const;
const SURVIVAL_PERCENTS = [25, 25, 40, 60, 85] as const;

type CollectorOptions = Pick<GameOptions, "collectorLevel" | "eggConversion">;

/** Returns how many eggs the collection bag holds. */
export function bagCapacity(options: CollectorOptions): number {
  return BAG_CAPACITIES[roleLevel(options, "collector") - 1]!;
}

/** Returns the percent chance that an egg of any color survives the converter. */
export function survivalPercent(options: CollectorOptions): number {
  if (options.eggConversion === "always") {
    return 100;
  }
  return options.eggConversion === "never" ? 0 : SURVIVAL_PERCENTS[roleLevel(options, "collector") - 1]!;
}
