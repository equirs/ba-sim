/**
 * Parts of single presets that their scripts share. The docs leave these out, since they fit few other strats. They can
 * change at any time, so be aware that your own scripts may break.
 *
 * @module ba-sim/presets
 */

export { fortyEightOnMain, FortyEightLure } from "./presets/w10-reg/reg-reserves";
export { sixtySixReservesBehind, lureLateSpawn, unluredSpawn } from "./presets/w10-x/x-66s";
export { SIXTY_NINE_SPAM, spamTenReserves, type TenSpam } from "./presets/w10-x/x-healer-spam";
export { secondWestSpecs, mainWestSpecs } from "./presets/w5/west-specs";
export { BAD_YOLO_END, badYolo, GOOD_YOLO_END, YOLO_LURE_SPOT, callBadYolo } from "./presets/w5/yolo";
export { rpThenBlock, type BlockRun } from "./presets/w6-60s/rps-before-block";
export { spamWithRps } from "./presets/w6-60s/rps-on-block";
export {
  xSevenCalledCapeClick,
  xSevenEndCall,
  capeClickFor,
  xSevenCapeAt,
  xSevenCautiousCall,
  xSevenEnd,
} from "./presets/w7-x/x-codes";
export { playXSevenReserves } from "./presets/w7-x/x-far-healer";
export {
  X_SEVEN_THREE_X,
  X_SEVEN_TWENTY_FOUR_STEP,
  X_SEVEN_TWO_X,
  xSevenFirstCall,
  xSevenFirstCallEnd,
  xSevenFortyTwoFirst,
  xSevenReserves,
  type XSevenCode,
} from "./presets/w7-x/x-healer-codes";
export {
  planXSevenReserves,
  X_SEVEN_CODE_SPAWNS,
  X_SEVEN_LATEST_SPAWN,
  xSevenLastSpawn,
  type FoodTicks,
  type XSevenReservePlan,
} from "./presets/w7-x/x-reserve-plan";
export { callXSevenWestRp, feedXSevenWestRp, xSevenWestRpCalled } from "./presets/w7-x/x-west-rp";
export { playXEightLastFoods } from "./presets/w8-x/x-healer-last-foods";
export { restockXEight } from "./presets/w8-x/x-healer-restock";
export { calledRp, foodsSparingOne } from "./presets/w8-x/x-healer-rps";
export { loadLateEggs } from "./presets/w8-x/x-late-eggs";
export { takeTrapEggs } from "./presets/w8-x/x-trap-eggs";
export { playBadBlueColl } from "./presets/w9-blue/bad-blue-coll";
export { playBadBlue } from "./presets/w9-blue/bad-blue-healer";
export {
  badBlue,
  holdTheStand,
  mainOn,
  OPEN_LAUNCHER_AT,
  shootDuringCapes,
  toTheLauncherStand,
  BAD_BLUE,
  NO_BLUE,
  CAPE_FROM,
  endsSoon,
} from "./presets/w9-blue/bad-blue";
export { BLUE_ONE_X, BLUE_TWO_X, blueFoodsDue, feedBlueRps, type BlueCode } from "./presets/w9-blue/blue-codes";
export {
  mayLeaveCannon,
  COLL_RENDER,
  TWO_A_RENDER,
  mainRenders,
  heldAwayFrom,
  onCollector,
  bothLeadRps,
  MAIN_RENDER_TILE,
} from "./presets/w9-blue/cannon-render";
export { staggerLures } from "./presets/w9-blue/lure-staggers";
export { rpOnMe } from "./presets/w9-blue/rps";
export { LURE_CALL } from "./presets/w9-blue/eighth-lure";
export { stallReds } from "./presets/w9-blue/stall-reds";
export { nearsEastCannonWall, healerOnMe } from "./utils/cannon/cannon-cues";
export { redsCalledFor, collectorRedShots, redsCall } from "./utils/cannon/red-calls";
export { holdsForRezonedRp, redTargets, type RedTargets } from "./utils/cannon/rp-sidestep";
export { cannonReady, runnerShotCalled, stackArrival } from "./utils/cannon/runner-shot";
export { defenderLateToWestCannon } from "./utils/cannon/shooting";
export { earliesRedsUntilCannon } from "./utils/defender/earlies";
export { follows } from "./utils/defender/east-relure";
export { LURE } from "./utils/defender/mid-start";
export { reserveFollows, AUTO_MULTI_EAST, AUTO_MULTI_WEST } from "./utils/defender/tordont";
export { westStart, westTrail } from "./utils/defender/west-start";
export { feedHeldByRunners, deadlinePassed } from "./utils/healer/healers";
export { endsLate, spamEnd } from "./utils/healer/natural-ends";
export { seenOnTheWay } from "./utils/healer/restocking";
export { checksOff } from "./utils/penance/reserves";
export {
  W1_STANDARD_FOODS,
  W2_EGGLESS_FOODS,
  W2_EARLIES_FOODS,
  W3_EGGLESS_FOODS,
  W3_EARLIES_FOODS,
  W4_STANDARD_FOODS,
  W5_54S_FOODS,
  W5_YOLO_FOODS,
  W5_CAPE_FOODS,
  W6_60S_FOODS,
  W6_57S_FOODS,
  W7_REG_FOODS,
  W7_X_FOODS,
  W8_NO_X_FOODS,
  W8_X_FOODS,
  W9_STANDARD_FOODS,
  W9_BLUE_FOODS,
  W10_REG_FOODS,
  W10_X_69S_FOODS,
  W10_X_66S_FOODS,
} from "./presets/food-spots";
export { RUN_UP_TUTORIAL } from "./presets/run-up-tutorial";
export { FAKE_XP_DROPS_TIP, LOADOUT_TIP, LOS_TIP } from "./presets/tutorial-tips";
