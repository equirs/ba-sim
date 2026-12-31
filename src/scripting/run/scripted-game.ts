import type { Command } from "../../sim/commands/commands";
import { InputQueue, type Controller } from "../../sim/controller";
import { Game, type Role } from "../../sim/game";
import type { GameOptions } from "../../sim/game-options";
import {
  displayName,
  isScroller,
  SEAT_ROLES,
  seatName,
  seatsOf,
  slotOf,
  startTile,
  type ScrollOrder,
  type Seat,
} from "../../sim/player/scroll-order";
import { POISON_FOODS } from "../../sim/items/items";
import type { Player } from "../../sim/player/player";
import type { Tile } from "../../sim/tile";
import { AttackerApi } from "../api/attacker-api";
import { CollectorApi } from "../api/collector-api";
import { DefenderApi } from "../api/defender-api";
import type { GameView, TeamMember } from "../views/game-view";
import { HealerApi } from "../api/healer-api";
import { PlayerApi, type ScriptNote } from "../api/player-api";
import { PenanceViews } from "../views/penance-views";
import { TeamPlans, type SeatsShared } from "./team-plans";
import type { HealerPlan } from "../healer-plan";
import { ScriptRunner, type RoleScript, type ScriptSteps } from "../script";
import type { SeatFailure, SeatMark, SeatMarkLog, SeatTrace, SeatTutorials } from "./seat-logs";

/** A script per seat, each written for the seat's role. */
export type SeatScripts = { readonly [S in Seat]?: RoleScript | undefined };

/** A team's scroll order and the scripts that play its seats. Seats without a script stand still and call. */
export interface Team {
  /** AAHCD by default. */
  readonly scrollOrder?: ScrollOrder;
  readonly scripts?: SeatScripts;
  /** What the healer's code tells every teammate, if it has one. */
  readonly healerPlan?: HealerPlan | null;
}

export interface ScriptPlay {
  readonly seat: Seat;
  readonly script: RoleScript;
}

/** How a seat plays: by its script, or by a controller such as the timeline's clicks. */
export type SeatPlay = ScriptPlay | { readonly seat: Seat; readonly controller: Controller };

/** A player's commands by the tick that applies them. */
export type CommandLog = ReadonlyMap<number, readonly Command[]>;

/** The commands each seat sent while playing a wave. */
export interface Recording {
  readonly options: GameOptions;
  /** The seats in the order their players act. */
  readonly seats: readonly RecordedSeat[];
  readonly notes: readonly ScriptNote[];
  readonly failures: readonly SeatFailure[];
  /** The tick the wave ended on. */
  readonly ticks: number;
  /** Each runner's free movements in spawn order, e.g. ["ws", "s"]. */
  readonly runnerMovements: readonly string[];
  /** Whether every runner died before the wave ended. */
  readonly allRunnersDead: boolean;
}

export interface RecordedSeat {
  readonly seat: Seat;
  readonly start: Tile;
  readonly role: Role;
  readonly scroller: boolean;
  readonly commands: CommandLog;
}

/** How a seat's commands reach the game, logged by the tick that applies them. */
interface SeatControl {
  /** The script's queued commands for a scripted seat, else the seat's controller. */
  source: Controller;
  readonly commands: Map<number, readonly Command[]>;
}

interface SeatedPlayer {
  readonly seat: Seat;
  readonly player: Player;
  readonly start: Tile;
  readonly role: Role;
  readonly scroller: boolean;
  /** Feeds the script's commands to the game, for a scripted seat. */
  readonly input: InputQueue;
  script: ScriptRunner | null;
  readonly control: SeatControl;
}

const DEFAULT_MAX_TICKS = 600;

/** Runs after each tick, e.g. to check the game or the commands that the seats sent. */
export type OnTick = (game: Game, scripted: ScriptedGame) => void;

/** Plays a wave with a script or controller per seat, logging the commands each seat sends. */
export class ScriptedGame {
  readonly game: Game;
  private readonly players: SeatedPlayer[] = [];
  /** Scripts stopped when their seat was taken over, kept for their marks. */
  private readonly stopped: { readonly seat: Seat; readonly script: ScriptRunner }[] = [];
  // whether a script in a healer seat has held poison, from when the penance healers count toward clearing the wave
  private poisoning = false;
  // the penance views the scripts share between two ticks
  private readonly shared: SeatsShared;
  // each script's view, which remembers what its player saw
  private readonly views: GameView[] = [];

  /** Seats a player in every seat of the scroll order, the defender first, then the rest in slot order. */
  constructor(
    options: GameOptions,
    plays: readonly SeatPlay[],
    readonly scrollOrder: ScrollOrder = "AAHCD",
    healerPlan: HealerPlan | null = null,
  ) {
    this.shared = { penance: new PenanceViews(), plans: new TeamPlans(healerPlan) };
    const seats = seatsOf(scrollOrder);
    const missing = plays.find((play) => !seats.includes(play.seat));
    if (missing !== undefined) {
      throw new Error(`${scrollOrder} has no ${missing.seat}`);
    }
    const playOf = (seat: Seat) => plays.find((play) => play.seat === seat);
    const defenderInput = new InputQueue();
    const defenderControl = control(playOf("defender"), defenderInput);
    this.game = new Game(options, logged(defenderControl));
    const { defender } = this.game;
    this.players.push({
      seat: "defender",
      player: defender,
      start: defender.position,
      role: "defender",
      scroller: false,
      input: defenderInput,
      script: null,
      control: defenderControl,
    });
    for (const seat of seats.filter((teammate) => teammate !== "defender")) {
      this.players.push(this.seatTeammate(seat, playOf(seat)));
    }
    const team = seats.map((seat) => this.teamMember(seat));
    for (const seated of this.players) {
      const me = team.find(({ player }) => player === seated.player)!;
      const api = apiFor(this.game, me, team, this.shared);
      this.views.push(api.game);
      seated.script = startScript(playOf(seated.seat), api);
    }
    this.runScripts();
  }

  get notes(): ScriptNote[] {
    return this.players.flatMap((player) => player.script?.notes ?? []).sort((a, b) => a.tick - b.tick);
  }

  /** Returns the tiles scripts have marked once the tick has finished, those of scripts taken over included. */
  marksAt(tick: number): SeatMark[] {
    return this.scripts().flatMap(({ seat, script }) => script.marksAt(tick).map((mark) => ({ seat, ...mark })));
  }

  /** Returns each seat's script's mark calls, those of scripts taken over included. */
  get markLogs(): SeatMarkLog[] {
    return this.scripts().map(({ seat, script }) => ({ seat, ...script.markLog }));
  }

  /** Returns where each seat's script waited, those of scripts taken over included. */
  get traces(): SeatTrace[] {
    return this.scripts().map(({ seat, script }) => ({ seat, trace: script.trace }));
  }

  /** Returns the tutorials each seat's script showed, those of scripts taken over included. */
  get tutorials(): SeatTutorials[] {
    return this.scripts().map(({ seat, script }) => ({ seat, shown: script.tutorials }));
  }

  get failures(): SeatFailure[] {
    return this.players.flatMap(({ seat, script }) => (script?.failure ? [{ seat, failure: script.failure }] : []));
  }

  /** Returns the seat's player, or null if the seat isn't in play. */
  playerOf(seat: Seat): Player | null {
    return this.seated(seat)?.player ?? null;
  }

  /** Returns the commands the seat sent so far, by the tick that applied them. */
  commandsOf(seat: Seat): CommandLog {
    return this.seated(seat)?.control.commands ?? new Map();
  }

  /** Returns the commands the seat's script sent for the next tick. */
  scriptCommandsOf(seat: Seat): readonly Command[] {
    const seated = this.seated(seat);
    return seated?.script === null ? [] : (seated?.input.peek() ?? []);
  }

  /** Stops the seat's script, if any, and plays the seat with the controller from the next tick on. */
  takeOver(seat: Seat, controller: Controller): void {
    const seated = this.seated(seat)!;
    seated.script?.stop();
    if (seated.script !== null) {
      this.stopped.push({ seat, script: seated.script });
    }
    seated.script = null;
    seated.input.clear();
    seated.control.source = controller;
  }

  /** Stops every script, which frees what they hold, e.g. a sandbox. */
  dispose(): void {
    this.players.forEach((player) => player.script?.stop());
  }

  /** Advances the game a tick with the commands the scripts sent, then runs each script to its next wait. */
  tick(): void {
    this.game.tick();
    this.runScripts();
    this.poisoning ||= this.players.some(
      ({ role, script, player }) =>
        role === "healer" && script !== null && POISON_FOODS.some((food) => player.inventory.count(food) > 0),
    );
  }

  /**
   * Returns whether the penance are dead, as far as the team deals with them. Healers only count once a script in a
   * healer seat has held poison, since no other script poisons them (e.g. a stand-in healer who only calls).
   */
  get cleared(): boolean {
    return this.poisoning ? this.game.waveEndTick !== null : this.game.runners.allDeadTick !== null;
  }

  /**
   * Plays on until the penance are dead, the wave is lost or failed by a death, or time runs out, calling `onTick` after
   * each tick.
   */
  finish(maxTicks = DEFAULT_MAX_TICKS, onTick?: OnTick): void {
    while (!this.cleared && !this.isLost() && this.game.failedOn === null && this.game.ticks < maxTicks) {
      this.tick();
      onTick?.(this.game, this);
    }
  }

  private seatTeammate(seat: Seat, play: SeatPlay | undefined): SeatedPlayer {
    const start = startTile(this.game.layout, this.scrollOrder, seat)!;
    const role = SEAT_ROLES[seat];
    const scroller = isScroller(this.scrollOrder, seat);
    const input = new InputQueue();
    const seatControl = control(play, input);
    const name = displayName(this.scrollOrder, seat);
    const player = this.game.addPlayer(start, role, logged(seatControl), { scroller, name, seat });
    return { seat, player, start, role, scroller, input, script: null, control: seatControl };
  }

  private teamMember(seat: Seat): TeamMember {
    const { role, player } = this.seated(seat)!;
    return { slot: slotOf(this.scrollOrder, seat)!, role, name: seatName(this.scrollOrder, seat), player };
  }

  // scripts see the game between ticks, as a person would before clicking. Only scripts read the views, so a replay
  // skips the cost of observing
  private runScripts(): void {
    this.shared.penance.clear();
    const scripted = this.players.flatMap(({ input, script }, i) =>
      script === null ? [] : [{ input, script, view: this.views[i]! }],
    );
    scripted.forEach(({ view }) => view.observe());
    scripted.forEach(({ input, script, view }) => {
      script.next().forEach((command) => input.push(view.withTrueIds(command)));
    });
  }

  // the scripts playing their seats, and those taken over
  private scripts(): { readonly seat: Seat; readonly script: ScriptRunner }[] {
    return [
      ...this.players.flatMap(({ seat, script }) => (script === null ? [] : [{ seat, script }])),
      ...this.stopped,
    ];
  }

  private seated(seat: Seat): SeatedPlayer | undefined {
    return this.players.find((player) => player.seat === seat);
  }

  // a finished defender script never repairs again, so a broken trap with runners left can't kill them, barring eggs
  private isLost(): boolean {
    const { runners, traps, defender, cannon } = this.game;
    const scriptFinished = this.seated("defender")?.script?.isFinished ?? false;
    const noTrap = scriptFinished && traps.east.charges === 0 && defender.activity === null;
    // a green's poison can still kill a runner, e.g. one a healer healed
    const poisoned = runners.list.some((runner) => !runner.dying && cannon.greenPoison.has(runner));
    return noTrap && runners.left > 0 && cannon.flights.length === 0 && !poisoned;
  }

  recording(): Recording {
    return {
      options: this.game.options,
      seats: this.players.map(({ seat, start, role, scroller, control }) => ({
        seat,
        start,
        role,
        scroller,
        commands: control.commands,
      })),
      notes: this.notes,
      failures: this.failures,
      ticks: this.game.ticks,
      runnerMovements: this.game.runners.freeMovements(),
      allRunnersDead: this.game.runners.allDeadTick !== null,
    };
  }
}

const ROLE_APIS = {
  attacker: AttackerApi,
  collector: CollectorApi,
  defender: DefenderApi,
  healer: HealerApi,
} as const satisfies Record<Role, unknown>;

function apiFor(game: Game, me: TeamMember, team: readonly TeamMember[], shared: SeatsShared): PlayerApi {
  return new ROLE_APIS[me.role](game, me, team, shared);
}

// a seat without a script or a controller stands still and calls, as any teammate would, never stocking first
function* callOnly(api: PlayerApi): ScriptSteps {
  api.keepCalling({ firstCall: "asap" });
  yield* api.wait();
}

function startScript(play: SeatPlay | undefined, api: PlayerApi): ScriptRunner | null {
  if (play === undefined) {
    return new ScriptRunner(api, callOnly(api));
  }
  if (!("script" in play)) {
    return null;
  }
  // a seat's play always holds a script for its role, whose API the seat gets
  return new ScriptRunner(api, (play.script as (api: PlayerApi) => ScriptSteps)(api));
}

function control(play: SeatPlay | undefined, input: InputQueue): SeatControl {
  return { source: play !== undefined && "controller" in play ? play.controller : input, commands: new Map() };
}

// returns the controller that plays the seat with its current source, logging what it sends
function logged(seat: SeatControl): Controller {
  return {
    takeCommands: (game, player) => {
      const sent = seat.source.takeCommands(game, player);
      if (sent.length > 0) {
        seat.commands.set(game.ticks, sent);
      }
      return sent;
    },
  };
}

/** Returns a controller that sends the logged commands on their ticks. */
export function replaying(log: CommandLog): Controller {
  return { takeCommands: (game) => [...(log.get(game.ticks) ?? [])] };
}

/** Returns a play for each seat the team has a script for. */
export function teamPlays({ scripts = {} }: Team): ScriptPlay[] {
  return Object.entries(scripts).flatMap(([seat, script]) =>
    script === undefined ? [] : [{ seat: seat as Seat, script }],
  );
}

/** Returns the commands the seat sent, or none if the seat wasn't in play. */
export function recordedCommands(recording: Recording, seat: Seat): CommandLog {
  return recording.seats.find((recorded) => recorded.seat === seat)?.commands ?? new Map();
}

/** Plays a whole wave with the team's scripts and returns what they sent. */
export function recordWave(options: GameOptions, team: Team): Recording {
  const scriptedGame = new ScriptedGame(options, teamPlays(team), team.scrollOrder, team.healerPlan ?? null);
  scriptedGame.finish();
  scriptedGame.dispose();
  return scriptedGame.recording();
}
