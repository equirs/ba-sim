import type { Participant } from "../game";
import type { Player } from "./player";
import type { Rng } from "../rng";

/**
 * How PIDs order the players' turns in a tick. The scroller's turn runs the wave's spawn checks and call changes, so a
 * player acting earlier uses the old call and can't reach what just spawned. "scroller-first" and "scroller-last" force
 * the extremes, and "rolled" gives each player a random PID.
 */
export type PidOrder = "scroller-first" | "scroller-last" | "rolled";

// the wiki's range for each player, which logs haven't checked in BA
const MIN_TICKS_PER_PID = 100;
const MAX_TICKS_PER_PID = 150;

interface RolledPid {
  readonly pid: number;
  readonly expiresOn: number;
}

/** Orders the players' turns each tick. */
export class PlayerTurns {
  private readonly rolled = new Map<Player, RolledPid>();

  constructor(
    private readonly order: PidOrder,
    private readonly rng: Rng,
  ) {}

  /** Returns the participants in the order they act on the tick, keeping the order given where PIDs don't decide it. */
  sorted(participants: readonly Participant[], tick: number): Participant[] {
    if (this.order === "rolled") {
      const pids = new Map(participants.map(({ player }) => [player, this.pidOf(player, tick)]));
      return [...participants].sort((a, b) => pids.get(a.player)! - pids.get(b.player)!);
    }
    const rest = participants.filter(({ scroller }) => !scroller);
    const scroller = participants.filter((participant) => participant.scroller);
    return this.order === "scroller-first" ? [...scroller, ...rest] : [...rest, ...scroller];
  }

  private pidOf(player: Player, tick: number): number {
    const current = this.rolled.get(player);
    if (current !== undefined && tick < current.expiresOn) {
      return current.pid;
    }
    // a player's first PID comes from before the wave, so it can expire at any point in its range
    const ticks =
      current === undefined
        ? 1 + this.rng.nextInt(MAX_TICKS_PER_PID)
        : MIN_TICKS_PER_PID + this.rng.nextInt(MAX_TICKS_PER_PID - MIN_TICKS_PER_PID + 1);
    const next = { pid: this.rng.next(), expiresOn: tick + ticks };
    this.rolled.set(player, next);
    return next.pid;
  }
}
