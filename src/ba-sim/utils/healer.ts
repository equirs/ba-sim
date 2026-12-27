/**
 * Stocking, feeding and playing healer codes.
 *
 * @module ba-sim/utils/healer
 * @category Utilities
 */

export { stockFirstCall, type FirstStock } from "./healer/first-stock";
export {
  takeThenStock,
  takeOnCallChange,
  restockCalledFood,
  restockLastCall,
  restockRegLastCall,
  restockNextCallFoods,
  type LastCallRestock,
  destroyAllFood,
  destroyVial,
  destroyOnTheWayBack,
  restockStep,
} from "./healer/restocking";
export {
  destroyOtherFood,
  feedUpTo,
  feedAroundRunners,
  feedWithOneClick,
  feedBlocking,
  followHealer,
  type FeedOptions,
  type RunnerSafeFeed,
  type Deadline,
} from "./healer/healers";
export {
  toTheDispenserAround,
  meetSix,
  feedCodeFoods,
  type CodeFoods,
  feedGuessingCall,
  bringOutReserves,
} from "./healer/one-x-healer";
export { rpToTheDispenser, rpOnTheWay, rpsOnTheWayBack, type OnTheWay, type WayBack } from "./healer/rp-on-the-way";
export {
  feedNear,
  type NearPlan,
  type DirectFeed,
  feedOnceOut,
  foodsOwed,
  landAtOrAfter,
  settleUntil,
} from "./healer/code-feeding";
export { standBy } from "./healer/standing-by";
export { feedFromTile, headForSpawn, meetOnTile } from "./healer/tile-feeding";
export { poisonUnfed, poisonUnfedNearby } from "./healer/unfed-healers";
export { besideMe, spamToTheEnd, type Spam } from "./healer/natural-ends";
export { playCode, lastHealerDeathTick } from "./healer/healer-codes";
export type { CodeStep, CodePlay } from "./healer/code-steps";
export { feedRegFirstCall, feedRegSecondCall, type RegCode, type AfterFirstCall } from "./healer/reg-healer";
export type { ReserveGoal } from "./penance/reserves";
export { inNarnia, narniaRps, callNarnias, narniaCalled } from "./healer/narnia";
export { callForceOnRunnerHeal, forceCalled } from "./healer/runner-heals";
export { finishHealers } from "./healer/finish-healers";
export { killLateHealers, lastDeathTickWithFoods } from "./healer/late-healers";
export type { Catch } from "./healer/lure-catching";
