import type { EggFlight } from "../../sim/cannon/cannon";
import type { EggTarget } from "../../sim/cannon/egg-targets";
import type { Healer } from "../../sim/penance/healers/healer";

/**
 * Returns the tick an npc got its latest graphic, or -1 before any. An npc has one graphic at a time, so a new one
 * replaces the last. An egg's smoke replaces it as the egg is fired, though it only shows once the egg lands.
 */
export function latestGraphicOn(npc: EggTarget | Healer, shots: readonly EggFlight[]): number {
  const sprayedOn = "sprayedOn" in npc ? (npc.sprayedOn ?? -1) : -1;
  const smokes = shots.filter(({ color, target }) => color !== "red" && target === npc);
  return Math.max(npc.stun.landedOn, sprayedOn, ...smokes.map(({ firedOn }) => firedOn));
}
