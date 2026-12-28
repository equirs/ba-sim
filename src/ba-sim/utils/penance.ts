/**
 * Finding runners, healers, fighters and rangers, and working out when they spawn and die.
 *
 * @module ba-sim/utils/penance
 * @category Utilities
 */

export { livingHealer, hasDied, isLiving, distanceTo, foodsEaten } from "./penance/last-seen";
export {
  livingCombatNpc,
  livingSpawnedFrom,
  spawnedFrom,
  spawnedAt,
  combatCleared,
  lastCombatNpcLeft,
  damageInFlight,
  ownHitsKill,
} from "./penance/combat-npcs";
export { healerNear } from "./healer/code-feeding";
export {
  lastHealerOut,
  checkHiddenAtSpawn,
  hideForSpawn,
  spawnHideDue,
  checkSeenAtSpawn,
  lastFreshSpawnClick,
  leaveForFreshSpawn,
  soonest,
} from "./penance/spawn-timing";
export { seenMoves, wentWestTwice, wentWestAndSouth } from "./penance/runner-moves";
export { expectFood, goesForFood, runnerFood, runnerHeading } from "./penance/runner-food";
export { targetsTile } from "./defender/tordont";
export { followsMe, luredTo, luredOntoRole, targetSlot, isWandering, healerHeading } from "./penance/healer-targets";
export { likelyTarget, possibleTargets, isTargetSure } from "./penance/target-guesses";
export { facesTile, FACING_ERROR, type TargetGuess, type TargetingNpc } from "./penance/target-suspects";
export { checkFollowsMe, watchTargets } from "./penance/check-target";
export { playerSearchOn } from "./healer/healer-search";
export {
  poisonTracker,
  type PoisonTracker,
  poisonEstimate,
  type PoisonEstimate,
  poisonHit,
  feedEstimate,
  regenOn,
  deathTick,
  outlivesPoison,
} from "./penance/poison";
export { deathTickAfter, nextHealerSpawnTick, unseenDeathTicks, spawnCheckAfter, spawnTicks } from "./penance/reserves";
export { ticksToKillHealers } from "./penance/healer-deaths";
