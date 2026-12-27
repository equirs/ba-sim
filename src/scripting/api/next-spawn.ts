import type * as BaSim from "../../ba-sim/core/api";
import { deathTickAfter, unseenDeathTicks } from "../../ba-sim/utils/penance/reserves";

/**
 * Returns the next spawn check if the player is sure a healer comes out on it: with no more food, poison leaves fewer
 * than the cap alive by then. Otherwise null, as it depends on the food still to come.
 */
export function sureNextSpawn(p: BaSim.PlayerApi, cap: number): number | null {
  const { game } = p;
  const living = game.healers.filter(({ dying }) => !dying);
  const deaths = [...living.map((healer) => deathTickAfter(healer, 0, game.tick)), ...unseenDeathTicks(p)];
  return deaths.filter((death) => death > game.nextSpawnCheckTick).length < cap ? game.nextSpawnCheckTick : null;
}
