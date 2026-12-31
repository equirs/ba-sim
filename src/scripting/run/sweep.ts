import type { ForcedCalls } from "../../sim/wave/calls";
import type { Game } from "../../sim/game";
import type { GameOptions } from "../../sim/game-options";
import type { HealerControl } from "../../sim/penance/healers/healer-control";
import type { PidOrder } from "../../sim/player/pid";
import type { Seat } from "../../sim/player/scroll-order";
import { checkChoicesUsed } from "../../sim/rolls/unused-choices";
import { runnerCounts } from "../../sim/waves";
import type { ScriptNote } from "../api/player-api";
import { ScriptedGame, teamPlays, type Team } from "./scripted-game";
import type { SeatFailure } from "./seat-logs";

export interface SweepOptions extends Team {
  readonly wave: number;
  /** Free movements to fix per runner; later ones are rolled from the seed. */
  readonly depth: number;
  /** How many runners, in spawn order, to try every permutation for. The rest roll their movements. */
  readonly runners?: number;
  /** Plays only the permutations that start with these movements, e.g. ["w"] to split a sweep across workers. */
  readonly prefix?: readonly string[];
  readonly seed?: number;
  readonly maxTicks?: number;
  /** Forced healer choices, e.g. one of HEALER_SCENARIOS. */
  readonly healerControl?: HealerControl;
  readonly pidOrder?: PidOrder;
  readonly spawnCombatNpcs?: boolean;
  readonly forcedCalls?: ForcedCalls;
  readonly bonesKit?: boolean;
  /** Whether the attackers start the wave potted. */
  readonly attackersPotted?: boolean;
  /** Game settings that override the rest, e.g. the UI's copied settings to replay its wave. */
  readonly game?: Partial<GameOptions>;
}

export interface SweepResult {
  /** Each runner's forced free movements, e.g. ["ws", "e"]. */
  readonly movements: readonly string[];
  /** The forced movements each runner got to use before the wave ended, e.g. ["w", ""]. */
  readonly usedMovements: readonly string[];
  /** The tick the last runner died, or null if the wave didn't finish. */
  readonly allDeadTick: number | null;
  /** The tick the last healer died, or null if any lived. */
  readonly healersDeadTick: number | null;
  /** The tick every runner and healer was dead, or null if the wave didn't reach it. */
  readonly waveEndTick: number | null;
  /** The seats walking when the wave ended, which carries into the next wave's lobby. */
  readonly walkingAtWaveEnd: readonly Seat[];
  /** The tick a player died, which fails the wave. */
  readonly failedOn: number | null;
  /** The tick each healer died on in spawn order, with null for ones that lived or never spawned. */
  readonly healerDeathTicks: readonly (number | null)[];
  readonly escapes: number;
  /** The tick each runner died on in spawn order, with null for ones that escaped or never died. */
  readonly deathTicks: readonly (number | null)[];
  /** The tick each runner spawned on, in spawn order. A runner that escapes and comes back counts again. */
  readonly spawnTicks: readonly number[];
  /** Runners that needed more free movements than were forced, so later ones were rolled. */
  readonly rolledRunners: readonly number[];
  readonly notes: readonly ScriptNote[];
  /** The errors that stopped scripts, by seat. */
  readonly failures: readonly SeatFailure[];
}

const DIRECTIONS = ["s", "e", "w"] as const;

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

/**
 * Plays the team's scripts against each runner permutation and reports how each wave went. A wave plays the same for every
 * permutation that agrees on the movements its runners used, so each such wave is only played once.
 */
export function sweep(options: SweepOptions): SweepResult[] {
  const runners = options.runners ?? runnerCounts(options.wave).total;
  const played: SweepResult[] = [];
  const prefix = options.prefix ?? [];
  const chosen = permutations(runners, options.depth).filter((movements) =>
    prefix.every((start, i) => movements[i]!.startsWith(start)),
  );
  return chosen.map((movements) => {
    const same = played.find(({ usedMovements }) => usedMovements.every((used, i) => movements[i]!.startsWith(used)));
    if (same !== undefined) {
      return { ...same, movements };
    }
    const result = play(options, movements);
    played.push(result);
    return result;
  });
}

/**
 * Plays one wave with the team's scripts, ending as ScriptedGame.finish does. Calls `onTick`
 * after each tick, e.g. to print the wave as it plays. Throws if a fixed choice can't happen or never got used.
 */
export function play(options: SweepOptions, movements: readonly string[], onTick?: (game: Game) => void): SweepResult {
  const scripted = new ScriptedGame(
    {
      wave: options.wave,
      seed: options.seed ?? 1,
      hammerEquipped: true,
      defenderLevel: 5,
      runnerMovements: movements,
      ...(options.healerControl === undefined ? {} : { healerControl: options.healerControl }),
      ...(options.pidOrder === undefined ? {} : { pidOrder: options.pidOrder }),
      ...(options.spawnCombatNpcs === undefined ? {} : { spawnCombatNpcs: options.spawnCombatNpcs }),
      ...(options.forcedCalls === undefined ? {} : { forcedCalls: options.forcedCalls }),
      ...(options.bonesKit === undefined ? {} : { bonesKit: options.bonesKit }),
      ...(options.attackersPotted === undefined ? {} : { attackersPotted: options.attackersPotted }),
      ...options.game,
    },
    teamPlays(options),
    options.scrollOrder,
    options.healerPlan ?? null,
  );
  scripted.finish(options.maxTicks, onTick);
  scripted.dispose();
  const { game } = scripted;
  checkChoicesUsed(game);
  return {
    movements,
    usedMovements: movements.map((forced, i) => forced.slice(0, game.runners.byId(i + 1)?.freeMovements.length ?? 0)),
    allDeadTick: game.runners.allDeadTick,
    healersDeadTick: game.healers.allDeadTick,
    waveEndTick: game.waveEndTick,
    walkingAtWaveEnd: game.walkingAtWaveEnd,
    failedOn: game.failedOn,
    healerDeathTicks: game.healers.deathTicks(),
    escapes: game.runners.escaped,
    deathTicks: game.runners.deathTicks(),
    spawnTicks: game.runners.spawnTicks(),
    rolledRunners: game.runners.rolledRunners(),
    notes: scripted.notes,
    failures: scripted.failures,
  };
}
