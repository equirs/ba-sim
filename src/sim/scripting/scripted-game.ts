import type { Command } from "../commands";
import { InputQueue } from "../controller";
import { Game, type GameOptions, type Role } from "../game";
import type { Player } from "../player";
import type { Tile } from "../tile";
import type { ScriptNote } from "./defender-api";
import { ScriptRunner, type DefenderScript } from "./script";

/** A stand-in teammate, scripted with the same API as the defender. */
export interface Teammate {
  readonly start: Tile;
  readonly role: Role;
  readonly script: DefenderScript;
}

/**
 * The scripts that play a wave: the defender's, and stand-in teammates' if the strategy needs them. Game options the
 * strategy relies on, such as an extended first call, override the ones it is played with.
 */
export interface ScriptedWave {
  readonly script: DefenderScript;
  readonly teammates?: readonly Teammate[];
  readonly game?: Partial<GameOptions>;
}

/** A player's commands by the tick that applies them. */
export type CommandLog = ReadonlyMap<number, readonly Command[]>;

/** The commands each script sent while playing a wave. */
export interface Recording {
  /** The options the wave was played with, including the strategy's own. */
  readonly options: GameOptions;
  readonly defender: CommandLog;
  readonly teammates: readonly { readonly start: Tile; readonly role: Role; readonly commands: CommandLog }[];
  readonly notes: readonly ScriptNote[];
  /** The tick the wave ended on. */
  readonly ticks: number;
  /** Each runner's free movements in spawn order, e.g. ["ws", "s"]. */
  readonly runnerMovements: readonly string[];
  /** Whether every runner died before the wave ended. */
  readonly allRunnersDead: boolean;
}

interface ScriptedPlayer {
  readonly start: Tile;
  readonly role: Role;
  readonly input: InputQueue;
  readonly script: ScriptRunner;
  readonly commands: Map<number, readonly Command[]>;
}

const DEFAULT_MAX_TICKS = 600;

/** Plays a wave with scripted players, logging the commands each one sends. */
export class ScriptedGame {
  readonly game: Game;
  private readonly players: ScriptedPlayer[];

  constructor(options: GameOptions, { script, teammates = [], game }: ScriptedWave) {
    const input = new InputQueue();
    this.game = new Game({ ...options, ...game }, input);
    this.players = [scripted(this.game, { player: this.game.defender, role: "defender", input }, script)];
    for (const { start, role, script: teammateScript } of teammates) {
      const teammateInput = new InputQueue();
      const player = this.game.addPlayer(start, role, teammateInput);
      this.players.push(scripted(this.game, { player, role, input: teammateInput }, teammateScript));
    }
  }

  get notes(): ScriptNote[] {
    return this.players.flatMap((player) => player.script.notes).sort((a, b) => a.tick - b.tick);
  }

  /** Runs each script to its next wait, then advances the game a tick with the commands they sent. */
  tick(): void {
    const appliesOn = this.game.ticks + 1;
    for (const { input, script, commands } of this.players) {
      const sent = script.next();
      if (sent.length > 0) {
        commands.set(appliesOn, sent);
      }
      sent.forEach((command) => input.push(command));
    }
    this.game.tick();
  }

  /** Plays on until the runners are dead or time runs out, calling `onTick` after each tick. */
  finish(maxTicks = DEFAULT_MAX_TICKS, onTick?: (game: Game) => void): void {
    while (this.game.runners.allDeadTick === null && this.game.ticks < maxTicks) {
      this.tick();
      onTick?.(this.game);
    }
  }

  recording(): Recording {
    const [defender, ...teammates] = this.players;
    return {
      options: this.game.options,
      defender: defender!.commands,
      teammates: teammates.map(({ start, role, commands }) => ({ start, role, commands })),
      notes: this.notes,
      ticks: this.game.ticks,
      runnerMovements: this.game.runners.freeMovements(),
      allRunnersDead: this.game.runners.allDeadTick !== null,
    };
  }
}

function scripted(game: Game, { player, role, input }: { player: Player; role: Role; input: InputQueue }, script: DefenderScript): ScriptedPlayer {
  return { start: player.position, role, input, script: new ScriptRunner(game, player, script), commands: new Map() };
}

/** Plays a whole wave with its scripts and returns what they sent. */
export function recordWave(options: GameOptions, wave: ScriptedWave): Recording {
  const scriptedGame = new ScriptedGame(options, wave);
  scriptedGame.finish();
  return scriptedGame.recording();
}
