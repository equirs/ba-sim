import type { Command } from "../commands";
import { InputQueue } from "../controller";
import { Game, type GameOptions } from "../game";
import type { Player } from "../player";
import type { Tile } from "../tile";
import type { ScriptNote } from "./defender-api";
import { ScriptRunner, type DefenderScript } from "./script";

/** A stand-in teammate, scripted with the same API as the defender. */
export interface Teammate {
  readonly start: Tile;
  readonly script: DefenderScript;
}

/** The scripts that play a wave: the defender's, and stand-in teammates' if the strategy needs them. */
export interface ScriptedWave {
  readonly script: DefenderScript;
  readonly teammates?: readonly Teammate[];
}

/** A player's commands by the tick that applies them. */
export type CommandLog = ReadonlyMap<number, readonly Command[]>;

/** The commands each script sent while playing a wave. */
export interface Recording {
  readonly defender: CommandLog;
  readonly teammates: readonly { readonly start: Tile; readonly commands: CommandLog }[];
  readonly notes: readonly ScriptNote[];
  /** The tick the wave ended on. */
  readonly ticks: number;
}

interface ScriptedPlayer {
  readonly start: Tile;
  readonly input: InputQueue;
  readonly script: ScriptRunner;
  readonly commands: Map<number, readonly Command[]>;
}

const DEFAULT_MAX_TICKS = 600;

/** Plays a wave with scripted players, logging the commands each one sends. */
export class ScriptedGame {
  readonly game: Game;
  private readonly players: ScriptedPlayer[];

  constructor(options: GameOptions, { script, teammates = [] }: ScriptedWave) {
    const input = new InputQueue();
    this.game = new Game(options, input);
    this.players = [scripted(this.game, this.game.defender, input, script)];
    for (const teammate of teammates) {
      const teammateInput = new InputQueue();
      this.players.push(scripted(this.game, this.game.addPlayer(teammate.start, teammateInput), teammateInput, teammate.script));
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
      defender: defender!.commands,
      teammates: teammates.map(({ start, commands }) => ({ start, commands })),
      notes: this.notes,
      ticks: this.game.ticks,
    };
  }
}

function scripted(game: Game, player: Player, input: InputQueue, script: DefenderScript): ScriptedPlayer {
  return { start: player.position, input, script: new ScriptRunner(game, player, script), commands: new Map() };
}

/** Plays a whole wave with its scripts and returns what they sent. */
export function recordWave(options: GameOptions, wave: ScriptedWave): Recording {
  const scriptedGame = new ScriptedGame(options, wave);
  scriptedGame.finish();
  return scriptedGame.recording();
}
