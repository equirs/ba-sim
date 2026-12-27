/**
 * What a script plays with. A script default-exports {@link defenderScript}, {@link healerScript},
 * {@link attackerScript} or {@link collectorScript}. Its `run` plays a wave with the API of its role, e.g.
 * {@link DefenderApi}, and {@link PlayerApi} holds what they share. {@link GameView} is what a script sees of the game,
 * and {@link ScriptSteps} explains `yield*`. The game's own numbers are in `ba-sim/mechanics`, and named tiles in
 * `ba-sim/tiles` and `ba-sim/tiles/w10`. The `ba-sim/utils` packages hold helpers written with this API.
 *
 * @module ba-sim
 * @category Core
 */

// the module's files may only import each other, since the sandbox compiles them into each script's runtime
export * from "./core/scripts";
export * from "./core/api";
export { tile } from "./core/tile";
