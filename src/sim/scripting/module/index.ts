/**
 * What a script plays with. A script default-exports {@link defenderScript}, {@link healerScript} or
 * {@link teammateScript}. Its `run` plays a wave with {@link DefenderApi}, {@link HealerApi} or {@link PlayerApi}.
 * {@link GameView} is what a script sees of the game, and {@link ScriptSteps} explains `yield*`. Named tiles are in
 * `ba-sim/tiles`. The `ba-sim/utils` packages hold helpers written with this API.
 *
 * @module ba-sim
 * @category Core
 */

// the module's files may only import each other, since the sandbox compiles them into each script's runtime
export * from "./core/scripts";
export * from "./core/api";
export { tile } from "./core/tile";
