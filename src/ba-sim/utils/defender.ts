/**
 * Mainstacks, trap food, multikills, trap crashes and leftover runners.
 *
 * @module ba-sim/utils/defender
 * @category Utilities
 */

export { PERFECT_STOCK_CLICK, stockAtStart } from "./defender/first-stock";
export { eastStart, eastStartToMainstack } from "./defender/east-start";
export { midStart, PICKUP_FOOD_TILE, spareBadFood } from "./defender/mid-start";
export {
  dropMainstack,
  holdTheTrap,
  multikillAlignedRunners,
  strandedRunners,
  blockWestCrash,
  dropAllBut,
} from "./defender/east-trap";
export {
  slowMultiClick,
  stackHardCrashes,
  waitForSoftStepOff,
  distractCrashedRunners,
  distractionTile,
} from "./defender/trap-crash";
export { setUpAutoMulti } from "./defender/tordont";
export { collectorBlocksWest, recoverWestRunner, RECOVERY_FOOD } from "./defender/west-runners";
export { hendiTriangle, TRIANGLE_FOODS } from "./defender/hendi-triangle";
export { relureEastOfCannon, type EastRelure } from "./defender/east-relure";
export { relureApart, type ApartRelure } from "./defender/relure-apart";
export { splitHealersEast, type HealerSplit } from "./defender/split-healers";
export { kiteAway } from "./defender/kite-healer";
export { killLeftoverRunners, repairIfBroken } from "./defender/cleanup/leftovers";
export type { LeftoverTiles } from "./defender/cleanup/leftover-prep";
export { grabLogs } from "./defender/cleanup/logs";
export { GOOD_FOOD_COLOR, BAD_FOOD_COLOR } from "./defender/food-colors";
