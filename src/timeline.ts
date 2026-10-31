import type { Command } from "./sim/commands";
import { InputQueue } from "./sim/controller";
import type { Game, GameOptions } from "./sim/game";
import type { ItemKind } from "./sim/items";
import type { Player } from "./sim/player";
import { seatsOf, type ScrollOrder, type Seat } from "./sim/scroll-order";
import { scriptSource } from "./sim/scripting/script-export";
import {
  ScriptedGame,
  wavePlays,
  type Recording,
  type ScriptedWave,
  type ScriptPlay,
  type SeatPlay,
} from "./sim/scripting/scripted-game";

/** A seat's clicks, or its script until a click for the seat takes it over. */
interface SeatTrack {
  readonly seat: Seat;
  play: ScriptPlay | null;
  log: Map<number, readonly Command[]>;
  readonly input: InputQueue;
}

/**
 * Owns the current game and records each hand-played seat's commands per tick, so the wave can be rebuilt at any
 * earlier tick by replaying them from the seed. Playing on after a rewind replays the recorded future; new input for a
 * seat while rewound replaces that seat's. Scripted seats play live and re-run from tick 0 on each rebuild, so they
 * react to new input. Input goes to the seat you play, which can change at any tick.
 */
export class Timeline {
  private scripted: ScriptedGame;
  private tracks: SeatTrack[] = [track("defender")];
  private scrollOrder: ScrollOrder = "AAHCD";
  private you: Seat = "defender";
  /** The tick the pending input applies on. */
  private inputTick = 1;
  /** The latest tick reached on the current branch. */
  private latest = 0;

  constructor(private options: GameOptions) {
    this.scripted = this.build();
  }

  get game(): Game {
    return this.scripted.game;
  }

  get latestTick(): number {
    return this.latest;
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

  /** Returns the player of the seat you play. */
  get player(): Player {
    return this.scripted.playerOf(this.you)!;
  }

  /** Queues the command for your seat's next tick. */
  push(command: Command): void {
    this.inputTick = this.game.ticks + 1;
    this.track(this.you).input.push(command);
  }

  /** Switches the seat you play. A seat with no player joins the wave from its start, idle until you click. */
  play(seat: Seat): void {
    this.you = seat;
    if (!this.tracks.some((existing) => existing.seat === seat)) {
      this.tracks.push(track(seat));
      this.rebuild(this.game.ticks);
    }
  }

  /** Returns your inventory as the client shows it, where a dragged item moves only on the next tick. */
  get shownInventory(): readonly (ItemKind | null)[] {
    return this.player.inventory.slots;
  }

  /** Returns your input waiting for the next tick. */
  get pending(): readonly Command[] {
    return this.track(this.you).input.peek();
  }

  /** Returns the recorded or scripted commands your seat's next tick plays, which live input replaces. */
  get upcoming(): readonly Command[] {
    const yours = this.track(this.you);
    if (yours.input.peek().length > 0) {
      return [];
    }
    return yours.play === null ? (yours.log.get(this.game.ticks + 1) ?? []) : this.scripted.scriptCommandsOf(this.you);
  }

  /** Advances a tick. A scripted seat with input stops its script, and keeps the commands it sent so far. */
  step(): void {
    const takenOver = this.tracks.filter((seat) => seat.play !== null && seat.input.peek().length > 0);
    for (const seat of takenOver) {
      seat.log = new Map(this.scripted.commandsOf(seat.seat));
      seat.play = null;
    }
    if (takenOver.length > 0) {
      this.rebuild(this.game.ticks);
    }
    this.scripted.tick();
    this.latest = Math.max(this.latest, this.game.ticks);
  }

  /** Returns the source of a script that clicks as your seat does on the current branch, including its recorded future. */
  scriptSource(): string {
    const played = this.build(false);
    while (played.game.ticks < this.latest) {
      played.tick();
    }
    return scriptSource(this.build(false), this.you, played.commandsOf(this.you));
  }

  /** Rebuilds the wave at the given tick, between 0 and the latest tick reached. Unapplied input is dropped. */
  seek(tick: number): void {
    this.tracks.forEach((seat) => seat.input.clear());
    this.rebuild(Math.min(Math.max(tick, 0), this.latest));
  }

  /**
   * Starts the wave over with no history, playing the seat given. A scripted wave plays out first, so the timeline
   * reaches its end. Returns that playthrough's recording.
   */
  restart(options: GameOptions, wave: ScriptedWave | null = null, seat: Seat = "defender"): Recording | null {
    this.options = options;
    this.scrollOrder = wave?.scrollOrder ?? "AAHCD";
    this.tracks = wave === null ? [track("defender")] : wavePlays(wave).map((play) => track(play.seat, play));
    this.you = this.seats.includes(seat) ? seat : "defender";
    if (!this.tracks.some((existing) => existing.seat === this.you)) {
      this.tracks.push(track(this.you));
    }
    this.inputTick = 1;
    this.latest = 0;
    let recording: Recording | null = null;
    if (wave !== null) {
      const played = this.build();
      played.finish();
      recording = played.recording();
      this.latest = recording.ticks;
    }
    this.rebuild(0);
    return recording;
  }

  // replays the wave to the tick, which leaves pending input for the tick after
  private rebuild(tick: number): void {
    this.scripted = this.build();
    while (this.game.ticks < tick) {
      this.scripted.tick();
    }
  }

  // without live input, e.g. to replay the branch for its commands
  private build(live = true): ScriptedGame {
    const plays = this.tracks.map(
      (seat): SeatPlay =>
        seat.play ?? {
          seat: seat.seat,
          controller: { takeCommands: (game) => this.commandsFor(seat, game.ticks, live) },
        },
    );
    return new ScriptedGame(this.options, plays, this.scrollOrder);
  }

  private track(seat: Seat): SeatTrack {
    return this.tracks.find((existing) => existing.seat === seat)!;
  }

  private commandsFor(seat: SeatTrack, tick: number, live: boolean): Command[] {
    const input = live && tick === this.inputTick ? seat.input.takeCommands() : [];
    if (input.length === 0) {
      return [...(seat.log.get(tick) ?? [])];
    }
    for (const recorded of [...seat.log.keys()].filter((t) => t >= tick)) {
      seat.log.delete(recorded);
    }
    seat.log.set(tick, input);
    this.latest = tick;
    return input;
  }
}

function track(seat: Seat, play: ScriptPlay | null = null): SeatTrack {
  return { seat, play, log: new Map(), input: new InputQueue() };
}
