/**
 * The script API. A script default-exports {@link defenderScript}, {@link healerScript} or {@link teammateScript}, whose `run` plays a wave
 * with {@link DefenderApi}, {@link HealerApi} or {@link PlayerApi}. {@link GameView} is what a script sees of the game, and
 * {@link ScriptSteps} explains `yield*`. Named tiles are in `ba-sim/tiles`, and pieces of the built-in strats in
 * `ba-sim/strats`.
 *
 * @module ba-sim
 */

// the module's files may only import each other, since the sandbox compiles them into each script's runtime
export * from "./core/api";
export * from "./core/scripts";
export * from "./core/tile";
export * from "./core/time";
