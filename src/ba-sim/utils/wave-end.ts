/**
 * Holding the wave end check until the last penance dies, with stalls and forcing items.
 *
 * @module ba-sim/utils/wave-end
 * @category Utilities
 */

export {
  holdWaveEndCheck,
  capeToEnd,
  penanceLeftToSpawn,
  waitForHealerOut,
  runnersDeathTick,
  dyingRunnersDieWithin,
} from "./wave-end/wave-end";
export { endWithLobbyWalk, type LobbyWalkPlan } from "./wave-end/natural-end";
export { lobbyWalk } from "./wave-end/lobby-walk";
export {
  guaranteedInterface,
  capeWithGuaranteedInterface,
  outlastsStall,
  SHOT_INTERVAL,
  type StallGuess,
} from "./wave-end/stall-forcing";
export { heldCapes } from "./wave-end/stalls";
export { callMoreTime, holdWithMoreTime } from "./wave-end/more-time";
