/**
 * Picking up, loading and shooting eggs, for any role.
 *
 * @module ba-sim/utils/cannon
 * @category Utilities
 */

export {
  takeEggs,
  takeWestEggs,
  type WestEggs,
  nearestEgg,
  groundEggs,
  pickupLandsOn,
  type EggSearch,
  type EggTileFilter,
  FIGHTER_EGG_SIDES,
  eggsHeld,
  convertToRed,
  eggsToEastCannon,
  loadReds,
  loadRedsSavingOne,
} from "./cannon/collecting";
export { westEggsToEastHopper, type WestEggTrip } from "./cannon/west-eggs";
export { toEastLauncher } from "./cannon/rp-sidestep";
export {
  shootHealers,
  shootAndReload,
  shootRpsEarly,
  shootAtTheCannon,
  type CannonPlan,
  shotsAtHealer,
  fireWhenReady,
  shootOnTimes,
  loadedEgg,
  keepsLastEgg,
  shootDuringStall,
  clickLandsInStall,
  clickInKnownStall,
} from "./cannon/shooting";
export { redStep, type RedPlan, redMayHit, redsWillKill } from "./cannon/cannon-cues";
export { launcherTarget } from "./cannon/launcher-target";
export { shootCapesAndStrayRunner } from "./cannon/stray-runner";
export { lastRunnerWanders } from "./cannon/wandering-runner";
export { launcherDistance } from "./cannon/launcher-distance";
export { runnerTarget, canShootRunner } from "./cannon/runner-shot";
export {
  shootLeftovers,
  fetchEggsForLeftovers,
  type LeftoverCannon,
  EAST_SIDE_CANNON,
  WEST_SIDE_CANNON,
} from "./cannon/leftover-eggs";
