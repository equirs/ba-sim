import type { Game, Participant } from "../game";
import { subjectName } from "../log/wave-log";
import { luresSeat } from "../penance/healers/healer-control";
import type { Runner } from "../penance/runners/runner";
import type { Tile } from "../tile";
import { waveStamp } from "../wave/schedule";
import type { ChoosingKind, NpcChoice } from "./fixed-choices";

/** An npc's next choice isn't one the game could make. */
export class ImpossibleChoiceError extends Error {
  constructor(
    message: string,
    readonly npc: { readonly kind: ChoosingKind; readonly id: number },
  ) {
    super(message);
  }
}

/** One healer's, fighter's or ranger's fixed choices, taken in order. Throws when the game can't make the next one. */
export class NpcChoices {
  #taken = 0;

  constructor(
    private readonly game: Game,
    readonly kind: ChoosingKind,
    readonly id: number,
    private readonly choices: readonly NpcChoice[],
  ) {
    const problem = kind === "healer" ? healerProblem(choices) : combatProblem(choices);
    if (problem !== null) {
      throw new Error(`${kind} ${id} ${problem}`);
    }
  }

  /** How many choices it has taken. */
  get taken(): number {
    return this.#taken;
  }

  /** Returns the choices it hasn't taken, for error messages. */
  left(): string[] {
    return this.choices.slice(this.#taken).map(describe);
  }

  /** Returns the chosen player, or null once every choice is taken. */
  player(seen: readonly Participant[]): Participant | null {
    const choice = this.#next("player");
    if (choice === null) {
      return null;
    }
    const names = seen.map(({ player }) => subjectName(this.game, player));
    const chosen = seen.find(({ seat }) => luresSeat(choice.player, seat));
    return this.#take(chosen ?? this.#fail(choice, `only sees ${names.join(", ")}`));
  }

  /** Returns the chosen runner, or null once every choice is taken. */
  runner(inRange: readonly Runner[]): Runner | null {
    const choice = this.#next("runner");
    if (choice === null) {
      return null;
    }
    const names = inRange.map((runner) => subjectName(this.game, runner));
    const chosen = inRange.find(({ id }) => id === choice.runner);
    return this.#take(chosen ?? this.#fail(choice, `only has ${names.join(", ")} in range`));
  }

  /** Returns where the idle npc roams to this tick, or null if it doesn't. */
  roam(): Tile | null {
    const next = this.choices[this.#taken];
    if (next?.kind !== "roam" || (next.on !== undefined && next.on > this.game.ticks)) {
      return null;
    }
    if (next.on !== undefined && next.on < this.game.ticks) {
      this.#fail(next, "wasn't idle then");
    }
    return this.#take(next.to);
  }

  #next<K extends NpcChoice["kind"]>(kind: K): Extract<NpcChoice, { kind: K }> | null {
    const next = this.choices[this.#taken];
    if (next === undefined) {
      return null;
    }
    if (!isKind(next, kind)) {
      return this.#fail(next, `targets a ${kind} first`);
    }
    return next;
  }

  #take<T>(chosen: T): T {
    this.#taken++;
    return chosen;
  }

  #fail(choice: NpcChoice, reason: string): never {
    const { ticks } = this.game;
    const message = `${this.kind} ${this.id} can't ${describe(choice)}: it ${reason} (${waveStamp(ticks)})`;
    throw new ImpossibleChoiceError(message, this);
  }
}

function healerProblem(choices: readonly NpcChoice[]): string | null {
  const targets = choices.filter(({ kind }) => kind !== "roam");
  const alternates = targets.every(({ kind }, i) => kind === (i % 2 === 0 ? "player" : "runner"));
  return alternates ? null : "must alternate players and runners, from a player";
}

function combatProblem(choices: readonly NpcChoice[]): string | null {
  if (choices.some(({ kind }) => kind === "runner")) {
    return "can't target runners";
  }
  const roamsLate = choices.some(({ kind }, i) => kind === "roam" && choices[i - 1]?.kind === "player");
  return roamsLate ? "only roams before its first target" : null;
}

function isKind<K extends NpcChoice["kind"]>(choice: NpcChoice, kind: K): choice is Extract<NpcChoice, { kind: K }> {
  return choice.kind === kind;
}

function describe(choice: NpcChoice): string {
  switch (choice.kind) {
    case "player":
      return `target the ${choice.player}`;
    case "runner":
      return `target runner ${choice.runner}`;
    case "roam": {
      const { x, y } = choice.to;
      return `roam to ${x},${y}${choice.on === undefined ? "" : ` at ${waveStamp(choice.on)}`}`;
    }
  }
}
