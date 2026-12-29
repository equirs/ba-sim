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
  readonly interfaces = new ScrollerInterfaces();
  private stalledThrough = 0;
  private stallStart = 0;
  private nextSpawn = SPAWN_INTERVAL_TICKS;
  private callChangeOn: number | null = null;
  private guaranteedInStall = false;
  private brokenOn: number | null = null;
  private opensShrinkBox = false;

  /**
   * Stalls the wave for the ticks from `from`, e.g. the main's skillcape emote. The shrink-me-quick's opens its message
   * box at the end, unless the stall held something that closes it.
   */
  stall(from: number, ticks: number, opensShrinkBox = false): void {
    this.opensShrinkBox = opensShrinkBox;
    if (from > this.stalledThrough) {
      this.guaranteedInStall = false;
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

  /**
   * Returns the tick of the next spawn check, which also ends the wave once every penance is dead. An open interface
   * holds it past this until something closes the interface.
   */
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

  get nextSpawnCheck(): number {
    return Math.max(this.nextSpawn, this.stalledThrough + 1);
  }

  /** Returns whether cannon events wait on the tick. */
  holdsCannonEvents(tick: number): boolean {
    return tick <= this.stalledThrough;
  }

  /** Clicks a prayer. A free scroller opens its message box, and a busy one queues it. */
  clickPrayer(busy: boolean, tick: number): void {
    this.interfaces.clickPrayer(busy, tick);
  }

  /** Reads a forcing item while the scroller is free. */
  readForcingItem(item: ForcingItem): void {
    this.interfaces.read(item);
  }

  /** Feels a locator orb, which closes the interface the scroller's queue opens next. */
  feelOrb(): void {
    this.interfaces.feelOrb();
  }

  /** Closes the open interface, as the scroller's own click does (e.g. a walk or the start of a stall). */
  closeInterface(): void {
    this.interfaces.close();
  }

  /**
   * Breaks the open interface and the next one queued, as a strong event does (e.g. a shot, hopper load, splat or
   * penance death). All of a tick's events break them once, and a locator orb's close is that break, so a note, tablet
   * and orb always leave one up. While the scroller is frozen it breaks the front of the queue instead, unless it's a
   * guaranteed one. Once the note's and tablet's seconds were both queued in the stall, one of them always stays. The
   * freeze lasts through the tick after the stall, until the queue opens one.
   */
  breakInterface(tick: number): void {
    if (!this.frozen(tick)) {
      if (this.brokenOn !== tick && !this.interfaces.orbPending) {
        this.interfaces.breakOpen();
      }
      this.brokenOn = tick;
      return;
    }
    this.dropShrinkBox();
    this.guaranteedInStall ||= this.interfaces.guaranteed;
    this.interfaces.breakQueued(this.guaranteedInStall);
  }

  /**
   * Clears every interface, as a ranged attack on its way to the scroller does each tick, unless a stall holds it off.
   */
  clearForShot(tick: number): void {
    this.dropShrinkBox();
    if (!this.isStalled(tick)) {
      this.interfaces.clear();
    }
  }

  /**
   * Closes the open interface, as a ranged hit does. While the scroller is frozen it clears the queue instead, even a
   * guaranteed second, except the prayers clicked after the shot was fired.
   */
  landShot(tick: number, firedOn: number): void {
    if (this.frozen(tick)) {
      this.dropShrinkBox();
      this.interfaces.clearQueuedThrough(firedOn);
      return;
    }
    if (this.brokenOn !== tick && !this.interfaces.orbPending) {
      this.interfaces.close();
    }
    this.brokenOn = tick;
  }

  /** Keeps a shrink-me-quick's message box from staying open once its stall ends, as anything held by the stall does. */
  dropShrinkBox(): void {
    this.opensShrinkBox = false;
  }

  private frozen(tick: number): boolean {
    return this.stalledThrough > 0 && tick <= this.stalledThrough + 1 && this.interfaces.open === null;
  }

  /**
   * Returns what happens on the tick, which follows the last one advanced. A call change clears the scroller's open and
   * queued interfaces, but not the queue of a frozen scroller (a prayer clicked during a shrink over the call change
   * shows once it ends). Then the scroller's queue opens the next interface unless a stall holds it.
   */
  advance(tick: number): ScheduledEvents {
    if (isUsualCallChange(tick)) {
      this.callChangeOn = Math.max(tick, this.stalledThrough + 1);
    }
    const callChange = this.callChangeOn === tick;
    if (callChange && !this.frozen(tick)) {
      this.interfaces.clear();
    }
    if (tick <= this.stalledThrough) {
      this.interfaces.clearOrbClose();
      return { spawn: false, callChange };
    }
    if (this.interfaces.orbPending) {
      this.brokenOn = tick;
    }
    if (this.opensShrinkBox && !callChange) {
      this.interfaces.openShrinkBox();
    }
    this.dropShrinkBox();
    if (this.interfaces.process()) {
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
