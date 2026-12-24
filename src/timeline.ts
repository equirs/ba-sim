import type { WaveLog } from "./sim/log/wave-log";
import type { HealerPlan } from "./sim/scripting/healer-plan";
import type { Command } from "./sim/commands/commands";
import { InputQueue, type Controller } from "./sim/controller";
import type { Game } from "./sim/game";
import type { GameOptions } from "./sim/game-options";
import type { ItemKind } from "./sim/items/items";
import type { Player } from "./sim/player/player";
import { seatsOf, type ScrollOrder, type Seat } from "./sim/player/scroll-order";
import { scriptSource } from "./sim/scripting/script-export";
import { runMarksAt, type WaveRun } from "./sim/scripting/wave-run";
import {
  recordedCommands,
  replaying,
  ScriptedGame,
  type Recording,
  type ScriptPlay,
  type SeatPlay,
  type Team,
} from "./sim/scripting/scripted-game";
import type { SeatFailure, SeatMark, SeatTrace } from "./sim/scripting/seat-logs";
import type { ShownTutorial } from "./sim/scripting/tutorial-log";

/** A seat's clicks, or its script until a click for the seat takes it over. */
interface SeatTrack {
  readonly seat: Seat;
  play: ScriptPlay | null;
  log: Map<number, readonly Command[]>;
  readonly input: InputQueue;
  /** Input that reached the server after the next tick began, which joins `input` once that tick has run. */
  readonly late: InputQueue;
}

/**
 * Owns the current game and records each hand-played seat's commands per tick, so the wave can be rebuilt at any
 * earlier tick by replaying them from the seed. Playing on after a rewind replays the recorded future; new input for a
 * seat while rewound replaces that seat's. Input goes to the seat you play, which can change at any tick.
 *
 * Scripted seats play live in the frontier, the game at the latest tick. A rewind replays every seat's logged commands
 * instead, so scrubbing never runs scripts. They re-run from tick 0 only when new input while rewound changes the
 * branch, so they react to it. A run played out elsewhere (e.g. in a worker) is adopted as a replay instead, until a
 * tick at its end takes the live scripts.
 */
export class Timeline {
  private frontier: ScriptedGame;
  /** The frontier, or a replay of it at an earlier tick. */
  private shown: ScriptedGame;
  private scrollOrder: ScrollOrder = "AAHCD";
  private healerPlan: HealerPlan | null = null;
  private tracks: SeatTrack[] = tracksOf({});
  private you: Seat = "defender";
  /** The tick the pending input applies on. */
  private inputTick = 1;
  /** Counts the frontiers built, since a new one re-runs the scripts. */
  private frontiers = 0;
  /** The adopted run the frontier replays, which holds its scripts' marks, traces and failures. */
  private run: WaveRun | null = null;

  constructor(private options: GameOptions) {
    this.frontier = this.build();
    this.shown = this.frontier;
  }

  get game(): Game {
    return this.shown.game;
  }

  /** Returns the latest tick reached on the current branch. */
  get latestTick(): number {
    return this.frontier.game.ticks;
  }

  /** Returns whether every runner dies by the latest tick reached on the current branch. */
  get allRunnersDead(): boolean {
    return this.frontier.game.runners.allDeadTick !== null;
  }

  /** Returns whether the wave ends by the latest tick reached on the current branch, with all penance dead. */
  get cleared(): boolean {
    return this.frontier.game.waveEndTick !== null;
  }

  /** Returns the seat you play. */
  get seat(): Seat {
    return this.you;
  }

  /** Returns the seats of the scroll order in play. */
  get seats(): readonly Seat[] {
    return seatsOf(this.scrollOrder);
  }

  get order(): ScrollOrder {
    return this.scrollOrder;
  }

  get wave(): number {
    return this.options.wave;
  }

  /** Returns the player of the seat you play. */
  get player(): Player {
    return this.shown.playerOf(this.you)!;
  }

  /** Returns whether a click made now reaches the server after the next tick begins, e.g. near a tick's end. */
  clicksLate: () => boolean = () => false;

  /** Queues the command for your seat's next tick, or the tick after when it arrives late. */
  push(command: Command): void {
    const yours = this.track(this.you);
    if (this.clicksLate()) {
      yours.late.push(command);
      return;
    }
    this.inputTick = this.game.ticks + 1;
    yours.input.push(command);
  }

  /** Switches the seat you play, one of the scroll order's. */
  play(seat: Seat): void {
    if (!this.seats.includes(seat)) {
      throw new Error(`${this.scrollOrder} has no ${seat}`);
    }
    this.you = seat;
  }

  /** Returns your inventory as the client shows it, where a dragged item moves only on the next tick. */
  get shownInventory(): readonly (ItemKind | null)[] {
    return this.player.inventory.slots;
  }

  /** Returns your input waiting for the next tick, and any that arrived late for it. */
  get pending(): readonly Command[] {
    const yours = this.track(this.you);
    return [...yours.input.peek(), ...yours.late.peek()];
  }

  /** Returns the recorded or scripted commands your seat's next tick plays, which live input replaces. */
  get upcoming(): readonly Command[] {
    const yours = this.track(this.you);
    if (yours.input.peek().length > 0 || yours.late.peek().length > 0) {
      return [];
    }
    const next = this.game.ticks + 1;
    if (this.shown !== this.frontier) {
      return this.frontier.commandsOf(this.you).get(next) ?? [];
    }
    return yours.play === null ? (yours.log.get(next) ?? []) : this.frontier.scriptCommandsOf(this.you);
  }

  /** Returns the recorded commands of the tick after the next, known only while replaying. */
  get afterUpcoming(): readonly Command[] {
    if (this.shown === this.frontier || this.track(this.you).input.peek().length > 0) {
      return [];
    }
    return this.frontier.commandsOf(this.you).get(this.game.ticks + 2) ?? [];
  }

  /** Advances a tick. A scripted seat with input stops its script, and keeps the commands it sent so far. */
  step(): void {
    this.tickWithInput();
    this.takeLateInput();
  }

  private tickWithInput(): void {
    // an adopted run has no live scripts to play on with
    if (this.run !== null && this.shown === this.frontier) {
      this.replaceFrontier(this.latestTick);
    }
    const withInput = this.tracks.filter((seat) => seat.input.peek().length > 0);
    if (this.shown !== this.frontier) {
      if (withInput.length === 0) {
        this.shown.tick();
        this.showFrontierIfCaughtUp();
        return;
      }
      // new input changes the branch here, so the scripts re-run to react to it
      this.replaceFrontier(this.game.ticks);
    }
    for (const seat of withInput.filter((withScript) => withScript.play !== null)) {
      seat.log = new Map(this.frontier.commandsOf(seat.seat));
      seat.play = null;
      this.frontier.takeOver(seat.seat, this.controller(seat));
    }
    this.frontier.tick();
  }

  /** Returns the source of a script that clicks as your seat does on the current branch, including its recorded future. */
  scriptSource(): string {
    return scriptSource(this.replay(), this.you, this.frontier.commandsOf(this.you));
  }

  // late input goes ahead of clicks made since, for the tick after the one that just ran
  private takeLateInput(): void {
    for (const seat of this.tracks.filter(({ late }) => late.peek().length > 0)) {
      const clicked = seat.input.takeCommands();
      [...seat.late.takeCommands(), ...clicked].forEach((command) => seat.input.push(command));
      this.inputTick = this.game.ticks + 1;
    }
  }

  /** Rebuilds the wave at the given tick, between 0 and the latest tick reached. Unapplied input is dropped. */
  seek(tick: number): void {
    this.tracks.forEach((seat) => {
      seat.input.clear();
      seat.late.clear();
    });
    this.show(Math.min(Math.max(tick, 0), this.latestTick));
  }

  /** The settings the wave plays with, e.g. to replay it in a dev tool. */
  get settings(): GameOptions {
    return this.options;
  }

  /**
   * Starts the wave over with no history, with the team and playing the seat given. A team with scripts plays out
   * first, so the timeline reaches the wave's end. Returns that playthrough's recording.
   */
  restart(options: GameOptions, team: Team = {}, seat: Seat = "defender"): Recording | null {
    this.options = options;
    this.scrollOrder = team.scrollOrder ?? "AAHCD";
    this.healerPlan = team.healerPlan ?? null;
    this.tracks = tracksOf(team);
    this.you = this.seats.includes(seat) ? seat : "defender";
    this.inputTick = 1;
    this.replaceFrontier(0);
    if (this.tracks.every((seat) => seat.play === null)) {
      return null;
    }
    this.frontier.finish();
    this.show(0);
    return this.frontier.recording();
  }

  /**
   * Starts the wave over as {@link restart} does, with the team's run already played out (e.g. by {@link playOut} in a
   * worker). The frontier replays the run's commands, which costs less than running the scripts. Returns its recording.
   */
  adopt(options: GameOptions, team: Team, seat: Seat, run: WaveRun): Recording {
    this.options = options;
    this.scrollOrder = team.scrollOrder ?? "AAHCD";
    this.healerPlan = team.healerPlan ?? null;
    this.tracks = tracksOf(team);
    this.you = this.seats.includes(seat) ? seat : "defender";
    this.inputTick = 1;
    this.frontier.dispose();
    this.frontiers++;
    const plays = this.tracks.map(({ seat: each }) => ({
      seat: each,
      controller: replaying(recordedCommands(run.recording, each)),
    }));
    this.frontier = new ScriptedGame(options, plays, this.scrollOrder);
    while (this.frontier.game.ticks < run.recording.ticks) {
      this.frontier.tick();
    }
    this.run = run;
    this.show(0);
    return run.recording;
  }

  /**
   * Gives the seat the team's script for it, or none, and plays the wave again from the start. Other seats keep their
   * clicks and scripts. Then shows the tick it was on, or the wave's new end if that comes first.
   */
  replaceScript(seat: Seat, team: Team): void {
    const tick = this.game.ticks;
    const track = this.track(seat);
    track.play = playOf(team, seat);
    track.log = new Map();
    this.tracks.forEach((each) => each.input.clear());
    const scripted = this.tracks.some((each) => each.play !== null);
    // a wave with scripts plays out, as on restart, and one played only by hand as far as it was played
    this.replaceFrontier(scripted ? 0 : this.latestTick);
    if (scripted) {
      this.frontier.finish();
    }
    this.show(Math.min(tick, this.latestTick));
  }

  /** The tiles scripts have marked by the shown tick, which scrubbing reads from the scripts' last run. */
  get scriptMarks(): readonly SeatMark[] {
    return this.run === null ? this.frontier.marksAt(this.game.ticks) : runMarksAt(this.run, this.game.ticks);
  }

  /** The tutorials your seat's script shows on the current branch, in order. */
  get tutorials(): readonly ShownTutorial[] {
    const seats = this.run?.tutorials ?? this.frontier.tutorials;
    return seats.filter(({ seat }) => seat === this.you).flatMap(({ shown }) => shown);
  }

  /** Where the scripts waited on the current branch, which grows as the frontier plays on. */
  get traces(): readonly SeatTrace[] {
    return this.run?.traces ?? this.frontier.traces;
  }

  /** Everything that happened on the current branch, up to its latest tick. */
  get log(): WaveLog {
    return this.frontier.game.log;
  }

  /** Changes when the scripts' run changes: when the frontier is rebuilt or plays on. */
  get runVersion(): string {
    return `${this.frontiers} ${this.latestTick}`;
  }

  /** The errors that stopped scripts on the current branch. */
  get failures(): readonly SeatFailure[] {
    return this.run?.recording.failures ?? this.frontier.failures;
  }

  // shows the frontier at its tick, or a replay of it at an earlier one
  private show(tick: number): void {
    if (tick === this.latestTick) {
      this.shown = this.frontier;
      return;
    }
    this.shown = this.replay();
    while (this.game.ticks < tick) {
      this.shown.tick();
    }
  }

  private showFrontierIfCaughtUp(): void {
    if (this.game.ticks === this.latestTick) {
      this.shown = this.frontier;
    }
  }

  // plays the wave live to the tick, with the scripts re-run from the start
  private replaceFrontier(tick: number): void {
    this.frontier.dispose();
    this.run = null;
    this.frontier = this.build();
    while (this.frontier.game.ticks < tick) {
      this.frontier.tick();
    }
    this.shown = this.frontier;
  }

  private build(): ScriptedGame {
    this.frontiers++;
    const plays = this.tracks.map(
      (seat): SeatPlay => seat.play ?? { seat: seat.seat, controller: this.controller(seat) },
    );
    return new ScriptedGame(this.options, plays, this.scrollOrder, this.healerPlan);
  }

  // every seat sends what it sent in the frontier, without input or scripts
  private replay(): ScriptedGame {
    const plays = this.tracks.map(({ seat }) => ({ seat, controller: replaying(this.frontier.commandsOf(seat)) }));
    return new ScriptedGame(this.options, plays, this.scrollOrder);
  }

  // the seat's recorded clicks, replaced from the tick of new input on
  private controller(seat: SeatTrack): Controller {
    return { takeCommands: (game) => this.commandsFor(seat, game.ticks) };
  }

  private track(seat: Seat): SeatTrack {
    return this.tracks.find((existing) => existing.seat === seat)!;
  }

  private commandsFor(seat: SeatTrack, tick: number): Command[] {
    const input = tick === this.inputTick ? seat.input.takeCommands() : [];
    if (input.length === 0) {
      return [...(seat.log.get(tick) ?? [])];
    }
    for (const recorded of [...seat.log.keys()].filter((t) => t >= tick)) {
      seat.log.delete(recorded);
    }
    seat.log.set(tick, input);
    return input;
  }
}

// a track for every seat of the team's scroll order, scripted where the team has a script for it
function tracksOf(team: Team): SeatTrack[] {
  return seatsOf(team.scrollOrder ?? "AAHCD").map((seat) => ({
    seat,
    play: playOf(team, seat),
    log: new Map(),
    input: new InputQueue(),
    late: new InputQueue(),
  }));
}

function playOf(team: Team, seat: Seat): ScriptPlay | null {
  const script = team.scripts?.[seat];
  return script === undefined ? null : { seat, script };
}
