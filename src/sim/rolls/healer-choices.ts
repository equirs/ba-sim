import type { Game, Participant } from "../game";
import { subjectName } from "../log/wave-log";
import { luresSeat } from "../penance/healers/healer-control";
import type { Runner } from "../penance/runners/runner";
import type { Tile } from "../tile";
import { waveStamp } from "../wave/schedule";
import type { HealerChoice } from "./fixed-choices";

/** One healer's fixed choices, taken in order. Throws when the game can't make the next one. */
export class HealerChoices {
  #taken = 0;

  constructor(
    private readonly game: Game,
    readonly id: number,
    private readonly choices: readonly HealerChoice[],
  ) {
    const targets = choices.filter(({ kind }) => kind !== "roam");
    if (targets.some(({ kind }, i) => kind !== (i % 2 === 0 ? "player" : "runner"))) {
      throw new Error(`healer ${id} must alternate players and runners, from a player`);
    }
  }

  /** Returns the choices it hasn't taken, for error messages. */
  left(): string[] {
    return this.choices.slice(this.#taken).map(describe);
  }

  /** Returns the chosen player, or null once every choice is taken. */
  player(seen: readonly Participant[]): Participant | null {
    const choice = this.#take("player");
    if (choice === null) {
      return null;
    }
    const names = seen.map(({ player }) => subjectName(this.game, player));
    return (
      seen.find(({ seat }) => luresSeat(choice.player, seat)) ?? this.#fail(choice, `only sees ${names.join(", ")}`)
    );
  }

  /** Returns the chosen runner, or null once every choice is taken. */
  runner(inRange: readonly Runner[]): Runner | null {
    const choice = this.#take("runner");
    if (choice === null) {
      return null;
    }
    const names = inRange.map((runner) => subjectName(this.game, runner));
    return (
      inRange.find(({ id }) => id === choice.runner) ?? this.#fail(choice, `only has ${names.join(", ")} in range`)
    );
  }

  /** Returns where the idle healer roams to this tick, or null if it doesn't. */
  roam(): Tile | null {
    const next = this.choices[this.#taken];
    if (next?.kind !== "roam" || (next.on !== undefined && next.on > this.game.ticks)) {
      return null;
    }
    if (next.on !== undefined && next.on < this.game.ticks) {
      this.#fail(next, "wasn't idle then");
    }
    this.#taken++;
    return next.to;
  }

  #take<K extends HealerChoice["kind"]>(kind: K): Extract<HealerChoice, { kind: K }> | null {
    const next = this.choices[this.#taken];
    if (next === undefined) {
      return null;
    }
    if (!isKind(next, kind)) {
      return this.#fail(next, `targets a ${kind} first`);
    }
    this.#taken++;
    return next;
  }

  #fail(choice: HealerChoice, reason: string): never {
    const { ticks } = this.game;
    throw new Error(`healer ${this.id} can't ${describe(choice)}: it ${reason} (${waveStamp(ticks)})`);
  }
}

function isKind<K extends HealerChoice["kind"]>(
  choice: HealerChoice,
  kind: K,
): choice is Extract<HealerChoice, { kind: K }> {
  return choice.kind === kind;
}

function describe(choice: HealerChoice): string {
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
