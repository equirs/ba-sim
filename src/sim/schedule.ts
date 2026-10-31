// Tick numbers match the ba-achievements plugin logs, where the wave's first tick is 1.

const CALL_INTERVAL = 50;
const SPAWN_INTERVAL = 10;
/** The tick the calls first change, at 30.6s. */
export const FIRST_CALL_CHANGE = 51;

export interface ScheduledEvents {
  /** Whether penance and logs spawn. */
  readonly spawn: boolean;
  readonly callChange: boolean;
}

/**
 * The wave's spawn checks (every 6s) and call changes (30.6s, then every 30s), which the scroller's stalls delay. A
 * check or change due during a stall happens on the tick after it ends. Later spawn checks keep the delay, but call
 * changes go back to their usual ticks.
 */
export class WaveSchedule {
  private stalledThrough = 0;
  private nextSpawn = SPAWN_INTERVAL;
  private callChangeDue = false;

  /** Stalls the wave for the ticks from `from`, e.g. the main's skillcape emote. */
  stall(from: number, ticks: number): void {
    this.stalledThrough = Math.max(this.stalledThrough, from + ticks - 1);
  }

  /** Returns what happens on the tick, which follows the last one advanced. */
  advance(tick: number): ScheduledEvents {
    this.callChangeDue ||= isUsualCallChange(tick);
    if (tick <= this.stalledThrough) {
      return { spawn: false, callChange: false };
    }
    const spawn = tick >= this.nextSpawn;
    if (spawn) {
      this.nextSpawn = tick + SPAWN_INTERVAL;
    }
    const callChange = this.callChangeDue;
    this.callChangeDue = false;
    return { spawn, callChange };
  }
}

/** Returns the ticks until the calls' usual change, which the in-game timer counts down to even when a stall extends a call. */
export function ticksUntilCallChange(tick: number): number {
  if (tick < FIRST_CALL_CHANGE) {
    return FIRST_CALL_CHANGE - tick;
  }
  return CALL_INTERVAL - ((tick - FIRST_CALL_CHANGE) % CALL_INTERVAL);
}

function isUsualCallChange(tick: number): boolean {
  return tick >= FIRST_CALL_CHANGE && (tick - FIRST_CALL_CHANGE) % CALL_INTERVAL === 0;
}

/**
 * Returns the wave time in seconds as the Ba Minigame plugin's in-wave timer shows it: 0.0 at the start, 6.0 on the
 * first penance spawn.
 */
export function waveSeconds(tick: number): number {
  return tick * 0.6;
}

/** Returns the tick the wave timer shows the time on, which counts in 0.6s steps. */
export function waveTick(seconds: number): number {
  return Math.round(seconds / 0.6);
}
