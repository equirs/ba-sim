import { InputQueue } from "../controller";
import { Game, type GameOptions } from "../game";
import { runnerCounts } from "../waves";
import type { ScriptNote } from "./defender-api";
import { ScriptRunner, type DefenderScript } from "./script";
import type { Tile } from "../tile";

export interface SweepOptions {
  readonly wave: number;
  readonly script: DefenderScript;
  /** Free movements to fix per runner; later ones are rolled from the seed. */
  readonly depth: number;
  /** How many runners, in spawn order, to try every permutation for. The rest roll their movements. */
  readonly runners?: number;
  readonly seed?: number;
  readonly maxTicks?: number;
  readonly game?: Partial<GameOptions>;
  /** A stand-in collector, scripted with the same API as the defender. */
  readonly collector?: Teammate;
}

export interface Teammate {
  readonly start: Tile;
  readonly script: DefenderScript;
}

export interface SweepResult {
  /** Each runner's forced free movements, e.g. ["ws", "e"]. */
  readonly movements: readonly string[];
  /** The tick the last runner died, or null if the wave didn't finish. */
  readonly allDeadTick: number | null;
  readonly escapes: number;
  /** The tick each runner died on in spawn order, with null for ones that escaped or never died. */
  readonly deathTicks: readonly (number | null)[];
  /** Runners that needed more free movements than were forced, so later ones were rolled. */
  readonly rolledRunners: readonly number[];
  readonly notes: readonly ScriptNote[];
}

const DIRECTIONS = ["s", "e", "w"] as const;
const DEFAULT_MAX_TICKS = 600;

/** Returns every combination of `depth` free movements for each of `runners` runners. */
export function permutations(runners: number, depth: number): string[][] {
  const perRunner = sequences(depth);
  let combos: string[][] = [[]];
  for (let i = 0; i < runners; i++) {
    combos = combos.flatMap((combo) => perRunner.map((movements) => [...combo, movements]));
  }
  return combos;
}

function sequences(depth: number): string[] {
  let found = [""];
  for (let i = 0; i < depth; i++) {
    found = found.flatMap((prefix) => DIRECTIONS.map((direction) => prefix + direction));
  }
  return found;
}

/** Plays the script against each runner permutation and reports how each wave went. */
export function sweep(options: SweepOptions): SweepResult[] {
  const runners = options.runners ?? runnerCounts(options.wave).total;
  return permutations(runners, options.depth).map((movements) => play(options, movements));
}

/**
 * Plays one wave with the script as the defender, ending when the runners are dead or time runs out. Calls `onTick`
 * after each tick, e.g. to print the wave as it plays.
 */
export function play(options: SweepOptions, movements: readonly string[], onTick?: (game: Game) => void): SweepResult {
  const input = new InputQueue();
  const game = new Game(
    {
      wave: options.wave,
      seed: options.seed ?? 1,
      hammerEquipped: true,
      defenderLevel: 5,
      ...options.game,
      runnerMovements: movements,
    },
    input,
  );
  const script = new ScriptRunner(game, game.defender, options.script);
  const teammates = options.collector === undefined ? [] : [addTeammate(game, options.collector)];
  const maxTicks = options.maxTicks ?? DEFAULT_MAX_TICKS;
  while (game.runners.allDeadTick === null && game.ticks < maxTicks) {
    script.next().forEach((command) => input.push(command));
    teammates.forEach((teammate) => teammate.script.next().forEach((command) => teammate.input.push(command)));
    game.tick();
    onTick?.(game);
  }
  return {
    movements,
    allDeadTick: game.runners.allDeadTick,
    escapes: game.runners.escaped,
    deathTicks: game.runners.deathTicks(),
    rolledRunners: game.runners.rolledRunners(),
    notes: [...script.notes, ...teammates.flatMap((teammate) => teammate.script.notes)].sort((a, b) => a.tick - b.tick),
  };
}

function addTeammate(game: Game, { start, script }: Teammate): { input: InputQueue; script: ScriptRunner } {
  const input = new InputQueue();
  const player = game.addPlayer(start, input);
  return { input, script: new ScriptRunner(game, player, script) };
}
