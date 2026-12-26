/**
 * Fighting, tagging and speccing fighters and rangers.
 *
 * @module ba-sim/utils/attacker
 * @category Utilities
 */

export { fightCombatNpcs } from "./attacker/fight-loop";
export {
  type FightPlan,
  fightOne,
  type FightOneOptions,
  attackOnce,
  bowFromSpot,
  swingsOffCallChange,
  switchTo,
  type Loadout,
  clawsBefore,
  meleeThenBlowpipe,
  BOW_RANGE,
  tag,
  tagWithBow,
  tagThenClawSpec,
  withinClickRange,
  darkBowLast,
  type LastBow,
} from "./attacker/fighting";
export {
  fightWest,
  fightWestThenDarkBow,
  type WestFight,
  type WestFightPlan,
  type WestStart,
} from "./attacker/west-fight";
export {
  cleanUpAlong,
  cleanUpFrom,
  cleanUpWhileWaiting,
  darkBowWhileWaiting,
  type CleanUpRun,
} from "./attacker/cleanup";
export { takeArrows } from "./attacker/attacking";
export { drinkPotions } from "./attacker/potions";
export { bowFor, cleanUpBow, finishingBow } from "./attacker/venator";
export { tagsFirst } from "./attacker/bows";
export { tagSixFirst, tagSpawnFirst, type FirstTag } from "./attacker/first-tag";
export { SpecLures } from "./attacker/spec-lures";
export { SafetySpec, ownFirstHit } from "./attacker/safety-spec";
export { inSightAtSpawnChecks, inSpawnSight, inSpawnSightBefore } from "./attacker/spawn-sight";
export { AttackSpots, type OffLimits } from "./attacker/off-limits";
