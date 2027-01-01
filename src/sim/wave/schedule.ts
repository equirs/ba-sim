import type { ForcingItem } from "../items/items";
import { ScrollerInterfaces } from "./scroller-interfaces";
import { waveSeconds, waveTick } from "../../ba-sim/core/time";
import { FIRST_CALL_CHANGE as FIRST_CHANGE_TIME, SPAWN_INTERVAL_TICKS } from "../../ba-sim/mechanics";

export { waveSeconds, waveTick } from "../../ba-sim/core/time";

// Tick numbers match the ba-achievements plugin logs, where the wave's first tick is 1.

const CALL_INTERVAL = 50;
const CALL_TIMER_SECONDS = 30;
/** The tick the calls first change, at 30.6s. */
export const FIRST_CALL_CHANGE = waveTick(FIRST_CHANGE_TIME);

export interface ScheduledEvents {
  /** Whether penance and logs spawn. */
  readonly spawn: boolean;
  readonly callChange: boolean;
}

/**
 * The wave's spawn checks (every 6s) and call changes (30.6s, then every 30s), which the scroller's stalls delay. A
 * check or change due during a stall happens on the tick after it ends. Later spawn checks keep the delay, but call
 * changes go back to their usual ticks. Chained stalls hold a spawn check, but not a call change, which happens once
 * the stall it came due in ends. The scroller's interfaces hold spawn checks too, but a call change breaks them. Stalls
 * also hold the hopper and egg depletion.
 */
export class WaveSchedule {
  private stalledThrough = 0;
  private stallStart = 0;
  private nextSpawn = SPAWN_INTERVAL_TICKS;
  private callChangeOn: number | null = null;
  private opensShrinkBox = false;

  constructor(readonly interfaces = new ScrollerInterfaces()) {}

  /**
   * Stalls the wave for the ticks from `from`, e.g. the main's skillcape emote. The shrink-me-quick's opens its message
   * box at the end.
   */
  stall(from: number, ticks: number, opensShrinkBox = false): void {
    this.opensShrinkBox = opensShrinkBox;
    if (from > this.stalledThrough) {
      this.stallStart = from;
    }
    this.stalledThrough = Math.max(this.stalledThrough, from + ticks - 1);
  }

  isStalled(tick: number): boolean {
    return tick <= this.stalledThrough;
  }

  /** Returns whether a stall or the scroller's interfaces hold spawn checks and death messages on the tick. */
  holdsChecks(tick: number): boolean {
    return this.isStalled(tick) || this.interfaces.holding;
  }

  /** Returns whether the current stall holds a call change on the tick, now or later. It holds one from the tick before. */
  holdsCallChange(tick: number): boolean {
    return this.isStalled(tick) && tick >= this.timerCallChange(this.stallStart - 1) - 1;
  }

  /** Returns the first tick of the current stall, or of a chain of stalls back to back. */
  get stallStartedOn(): number {
    return this.stallStart;
  }

  /** Returns the first tick of the call change the call timer shows next after the tick, ignoring stalls. */
  timerCallChange(tick: number): number {
    const after = Math.max(tick + 1, FIRST_CALL_CHANGE);
    return FIRST_CALL_CHANGE + Math.ceil((after - FIRST_CALL_CHANGE) / CALL_INTERVAL) * CALL_INTERVAL;
  }

  /** Returns the first tick after the current stall. */
  get stallEndsOn(): number {
    return this.stalledThrough + 1;
  }

  /** Returns the tick of the next call change after the tick, which a stall over the usual one delays to its end. */
  nextCallChange(tick: number): number {
    if (this.callChangeOn !== null && this.callChangeOn > tick) {
      return this.callChangeOn;
    }
    const usual = this.timerCallChange(tick);
    return usual <= this.stalledThrough ? this.stalledThrough + 1 : usual;
  }

  /** The tick of the latest spawn check, or null before the first. */
  lastSpawnCheck: number | null = null;

  /**
   * Returns the tick of the next spawn check, which also ends the wave once every penance is dead. An open interface
   * holds it past this until something closes the interface.
   */
  get nextSpawnCheck(): number {
    return Math.max(this.nextSpawn, this.stalledThrough + 1);
  }

  /** Returns whether an interface holds the next spawn check past its tick, if nothing new happens after the tick given. */
  holdsNextCheck(tick: number): boolean {
    if (!this.interfaces.holding && !this.opensShrinkBox) {
      return false;
    }
    const ahead = new WaveSchedule(this.interfaces.copy());
    ahead.stalledThrough = this.stalledThrough;
    ahead.nextSpawn = this.nextSpawn;
    ahead.opensShrinkBox = this.opensShrinkBox;
    const check = Math.max(this.nextSpawnCheck, tick + 1);
    for (let next = tick + 1; next < check; next++) {
      ahead.advance(next);
    }
    return !ahead.advance(check).spawn;
  }

  /** Returns whether cannon events wait on the tick. */
  holdsCannonEvents(tick: number): boolean {
    return tick <= this.stalledThrough;
  }

  /** Clicks a prayer. A free scroller opens its message box, and a busy one queues it. */
  clickPrayer(busy: boolean): void {
    this.interfaces.clickPrayer(busy);
  }

  /** Reads a forcing item while the scroller is free. */
  readForcingItem(item: ForcingItem): void {
    this.interfaces.read(item);
  }

  /** Closes the open interface, as the scroller's own click does (e.g. a walk or the start of a stall). */
  closeInterface(): void {
    this.interfaces.close();
  }

  /**
   * Returns what happens on the tick, which follows the last one advanced. The call change joins the scroller's queue a
   * tick early, at 30.0, so it closes a free scroller's interfaces from then on. The queue doesn't run during a stall.
   */
  advance(tick: number): ScheduledEvents {
    if (isUsualCallChange(tick + 1)) {
      this.interfaces.queueBreak("call-change", tick + 1);
    }
    if (isUsualCallChange(tick)) {
      this.callChangeOn = Math.max(tick, this.stalledThrough + 1);
    }
    const callChange = this.callChangeOn === tick;
    if (this.isStalled(tick)) {
      return { spawn: false, callChange };
    }
    if (this.opensShrinkBox) {
      this.opensShrinkBox = false;
      this.interfaces.openShrinkBox();
    }
    if (this.interfaces.process(tick)) {
      return { spawn: false, callChange };
    }
    const spawn = tick >= this.nextSpawn;
    if (spawn) {
      this.nextSpawn = tick + SPAWN_INTERVAL_TICKS;
      this.lastSpawnCheck = tick;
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

/** Returns the tick's wave time as chat lines write it, e.g. "[28.8]". */
export function waveStamp(tick: number): string {
  return `[${waveSeconds(tick).toFixed(1)}]`;
}
