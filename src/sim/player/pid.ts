import type { Participant } from "../game";
import type { Player } from "./player";
import type { WaveRolls } from "../rolls/wave-rolls";

/**
 * How PIDs order the players' turns in a tick. The scroller's turn runs the wave's spawn checks and call changes, so a
 * player acting earlier uses the old call and can't reach what just spawned. "scroller-first" and "scroller-last" force
 * the extremes, and "rolled" gives each player a random PID.
 */
export type PidOrder = "scroller-first" | "scroller-last" | "rolled";

interface RolledPid {
  readonly pid: number;
  readonly expiresOn: number;
}

/** Orders the players' turns each tick. */
export class PlayerTurns {
  private readonly rolled = new Map<Player, RolledPid>();

  constructor(
    private readonly order: PidOrder,
    private readonly rolls: Pick<WaveRolls, "pid">,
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
    const { pid, ticks } = this.rolls.pid(current === undefined);
    this.rolled.set(player, { pid, expiresOn: tick + ticks });
    return pid;
  }
}
