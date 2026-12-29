/**
 * Small helpers any script can use: comparing tiles, wave times, and running steps with a check each tick.
 *
 * @module ba-sim/utils/basics
 * @category Utilities
 */

export { sameTile, chebyshev, manhattan, angleToward } from "../core/tile";
export { waveTick, waveSeconds, typedTime, TICK } from "../core/time";
export { eachTick, stopWhen } from "./basics/each-tick";
export { timedTutorials, type TimedTutorial } from "./basics/timed-tutorials";
export { letLand } from "./movement/landing";
