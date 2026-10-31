import type { Command } from "../commands";
import { InputQueue } from "../controller";
import { Game, type GameOptions, type Role } from "../game";
import type { Player } from "../player";
import { isScroller, SEAT_ROLES, startTile, type ScrollOrder, type TeammateSeat } from "../scroll-order";
import type { Tile } from "../tile";
import { DefenderApi } from "./defender-api";
import { PlayerApi, type ScriptNote } from "./player-api";
import { ScriptRunner, type DefenderScript, type Script, type ScriptSteps } from "./script";

/** A stand-in teammate, scripted with the shared player API. */
export interface Teammate {
  readonly seat: TeammateSeat;
  readonly script: Script;
}

/** The scripts that play a wave: the defender's, and stand-in teammates' if the strategy needs them. */
export interface ScriptedWave {
  readonly script: DefenderScript;
  /** Teammates spawn on their seat's slot. Seats without one stay empty. */
  readonly teammates?: readonly Teammate[];
  /** AAHCD by default. */
  readonly scrollOrder?: ScrollOrder;
}

/** A player's commands by the tick that applies them. */
export type CommandLog = ReadonlyMap<number, readonly Command[]>;

/** The commands each script sent while playing a wave. */
export interface Recording {
  readonly options: GameOptions;
  readonly defender: CommandLog;
  readonly teammates: readonly RecordedTeammate[];
  readonly notes: readonly ScriptNote[];
  /** The tick the wave ended on. */
  readonly ticks: number;
  /** Each runner's free movements in spawn order, e.g. ["ws", "s"]. */
  readonly runnerMovements: readonly string[];
  /** Whether every runner died before the wave ended. */
  readonly allRunnersDead: boolean;
}

export interface RecordedTeammate {
  readonly start: Tile;
  readonly role: Role;
  readonly scroller: boolean;
  readonly commands: CommandLog;
}

interface ScriptedPlayer {
  readonly start: Tile;
  readonly role: Role;
  readonly scroller: boolean;
  readonly input: InputQueue;
  readonly script: ScriptRunner;
  readonly commands: Map<number, readonly Command[]>;
}

const DEFAULT_MAX_TICKS = 600;

/** Plays a wave with scripted players, logging the commands each one sends. */
export class ScriptedGame {
  readonly game: Game;
  private readonly players: ScriptedPlayer[];

  constructor(options: GameOptions, { script, teammates = [], scrollOrder = "AAHCD" }: ScriptedWave) {
    const input = new InputQueue();
    this.game = new Game(options, input);
    const defender = new DefenderApi(this.game, this.game.defender);
    const seat = { player: this.game.defender, role: "defender", scroller: false, input } as const;
    this.players = [scripted(seat, defender, script(defender))];
    for (const { seat, script: teammateScript } of teammates) {
      const start = startTile(this.game.layout, scrollOrder, seat);
      if (start === null) {
        throw new Error(`${scrollOrder} has no ${seat}`);
      }
      const role = SEAT_ROLES[seat];
      const scroller = isScroller(scrollOrder, seat);
      const teammateInput = new InputQueue();
      const player = this.game.addPlayer(start, role, teammateInput, scroller);
      const api = new PlayerApi(this.game, player);
      this.players.push(scripted({ player, role, scroller, input: teammateInput }, api, teammateScript(api)));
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

  /** Plays on until the runners are dead, the wave is lost, or time runs out, calling `onTick` after each tick. */
  finish(maxTicks = DEFAULT_MAX_TICKS, onTick?: (game: Game) => void): void {
    while (this.game.runners.allDeadTick === null && !this.isLost() && this.game.ticks < maxTicks) {
      this.tick();
      onTick?.(this.game);
    }
  }

  // a finished defender script never repairs again, so a broken trap with runners left can't kill them
  private isLost(): boolean {
    const { runners, traps, defender } = this.game;
    return this.players[0]!.script.isFinished && traps.east.charges === 0 && defender.activity === null && runners.left > 0;
  }

  recording(): Recording {
    const [defender, ...teammates] = this.players;
    return {
      options: this.game.options,
      defender: defender!.commands,
      teammates: teammates.map(({ start, role, scroller, commands }) => ({ start, role, scroller, commands })),
      notes: this.notes,
      ticks: this.game.ticks,
      runnerMovements: this.game.runners.freeMovements(),
      allRunnersDead: this.game.runners.allDeadTick !== null,
    };
  }
}

interface ScriptedSeat {
  readonly player: Player;
  readonly role: Role;
  readonly scroller: boolean;
  readonly input: InputQueue;
}

function scripted({ player, role, scroller, input }: ScriptedSeat, api: PlayerApi, steps: ScriptSteps): ScriptedPlayer {
  return { start: player.position, role, scroller, input, script: new ScriptRunner(api, steps), commands: new Map() };
}

/** Plays a whole wave with its scripts and returns what they sent. */
export function recordWave(options: GameOptions, wave: ScriptedWave): Recording {
  const scriptedGame = new ScriptedGame(options, wave);
  scriptedGame.finish();
  return scriptedGame.recording();
}
