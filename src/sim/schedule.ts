import type { StallKind } from "./stalls";

// Tick numbers match the ba-achievements plugin logs, where the wave's first tick is 1.

const CALL_INTERVAL = 50;
const SPAWN_INTERVAL = 10;
const CALL_TIMER_SECONDS = 30;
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
 * changes go back to their usual ticks. Chained stalls hold a spawn check, but not a call change, which happens once the
 * stall it came due in ends. See {@link StallKind} for how stalls treat the hopper and egg depletion.
 */
export class WaveSchedule {
  private stalledThrough = 0;
  private runningThrough = 0;
  private stackedThrough = 0;
  private nextSpawn = SPAWN_INTERVAL;
  private callChangeOn: number | null = null;

  /** Stalls the wave for the ticks from `from`, e.g. the main's skillcape emote. */
  stall(from: number, ticks: number, kind: StallKind = "running"): void {
    this.stalledThrough = Math.max(this.stalledThrough, from + ticks - 1);
    if (kind === "running") {
      this.runningThrough = Math.max(this.runningThrough, from + ticks - 1);
    } else if (kind === "stacked") {
      this.stackedThrough = Math.max(this.stackedThrough, from + ticks - 1);
    }
  }

  isStalled(tick: number): boolean {
    return tick <= this.stalledThrough;
  }

  /** Returns the first tick after the current stall. */
  get stallEndsOn(): number {
    return this.stalledThrough + 1;
  }

  /** Returns the tick of the next spawn check, which also ends the wave once every penance is dead. */
  get nextSpawnCheck(): number {
    return Math.max(this.nextSpawn, this.stalledThrough + 1);
  }

  /** Returns whether cannon events wait on the tick. */
  holdsCannonEvents(tick: number): boolean {
    return tick <= this.runningThrough;
  }

  /** Dismisses a lone open interface, so what it held happens from this tick unless another stall holds it. */
  dismissOpenInterface(tick: number): void {
    const held = Math.max(this.runningThrough, this.stackedThrough, tick - 1);
    this.stalledThrough = Math.min(this.stalledThrough, held);
  }

  /**
   * Returns whether a call change comes after the tick `after` and by the tick `by`, as far as the stalls so far tell. A
   * change due during a stall happens on the tick after it ends.
   */
  callChangesBetween(after: number, by: number): boolean {
    if (this.callChangeOn !== null && this.callChangeOn > after && this.callChangeOn <= by) {
      return true;
    }
    const usual = Math.max(
      FIRST_CALL_CHANGE,
      FIRST_CALL_CHANGE + Math.ceil((after + 1 - FIRST_CALL_CHANGE) / CALL_INTERVAL) * CALL_INTERVAL,
    );
    return Math.max(usual, this.stalledThrough + 1) <= by;
  }

  /** Returns what happens on the tick, which follows the last one advanced. */
  advance(tick: number): ScheduledEvents {
    if (isUsualCallChange(tick)) {
      this.callChangeOn = Math.max(tick, this.stalledThrough + 1);
    }
    const callChange = this.callChangeOn === tick;
    if (tick <= this.stalledThrough) {
      return { spawn: false, callChange };
    }
    const spawn = tick >= this.nextSpawn;
    if (spawn) {
      this.nextSpawn = tick + SPAWN_INTERVAL;
    }
    return { spawn, callChange };
  }
}

/**
 * Returns the seconds RuneLite's call timer shows, from 30 down to 1. It counts client time, so it changes on whole
 * seconds of the wave timer (e.g. 19 to 18 at 12.0), and stalls don't delay it.
 */
export function callTimerSeconds(tick: number, msSinceTick: number): number {
  const whole = Math.floor((tick * 600 + msSinceTick) / 1000);
  return CALL_TIMER_SECONDS - (whole % CALL_TIMER_SECONDS);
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

/** Returns the tick's wave time as chat lines write it, e.g. "[28.8]". */
export function waveStamp(tick: number): string {
  return `[${waveSeconds(tick).toFixed(1)}]`;
}

/** Returns the tick the wave timer shows the time on, which counts in 0.6s steps. */
export function waveTick(seconds: number): number {
  return Math.round(seconds / 0.6);
}
