import type { ForcingItem } from "../items/items";

/**
 * An interface that holds the wave while the scroller has it up: a forcing item's first (e.g. the note itself), the
 * second it queues when the scroller closes the first (e.g. "The rest of the note has been destroyed by the fire."),
 * BA's prayer message box, the shrink-me-quick's message box, or the pet rock's chat interface, assumed to hold checks
 * like the others.
 */
export interface ScrollerInterface {
  readonly kind: "first" | "second" | "prayer" | "shrink" | "pet-rock";
  /** The forcing item that opened it, or null for the rest. */
  readonly item: ForcingItem | null;
}

interface QueuedInterface extends ScrollerInterface {
  /** The tick a stalled scroller clicked the prayer, for a prayer's box. */
  readonly clickedOn?: number;
}

const PRAYER_BOX: ScrollerInterface = { kind: "prayer", item: null };
const SHRINK_BOX: ScrollerInterface = { kind: "shrink", item: null };
const PET_ROCK: ScrollerInterface = { kind: "pet-rock", item: null };

/**
 * The scroller's open interface and the queue behind it, which holds the wave's spawn checks while either has one.
 * Teammates each have their own, which don't hold the wave or include the forcing items'. An interface stays open until
 * something closes it. When a forcing item's first closes, its second joins the queue, unless something clears them
 * all.
 */
export class ScrollerInterfaces {
  /** Runs when the open interface changes, with the one that closed and the one that opened. */
  onChange: ((closed: ScrollerInterface | null, opened: ScrollerInterface | null) => void) | null = null;
  private shown: ScrollerInterface | null = null;
  private queue: QueuedInterface[] = [];
  private orbClose = false;

  get open(): ScrollerInterface | null {
    return this.shown;
  }

  private get current(): ScrollerInterface | null {
    return this.shown;
  }

  private set current(next: ScrollerInterface | null) {
    const closed = this.shown;
    this.shown = next;
    if (closed !== next) {
      this.onChange?.(closed, next);
    }
  }

  /** Returns the queued interfaces in the order they open. */
  get queued(): readonly ScrollerInterface[] {
    return this.queue;
  }

  /** Returns whether an interface is open or queued, which holds the wave's spawn checks and death messages. */
  get holding(): boolean {
    return this.current !== null || this.queue.length > 0;
  }

  /** Returns how many closes clear them all. A stall's queued prayer boxes open together, so they count as one. */
  get up(): number {
    const seconds = this.queue.filter(({ kind }) => kind === "second").length;
    const prayers = this.queue.length > seconds ? 1 : 0;
    return (this.current === null ? 0 : 1) + seconds + prayers;
  }

  /** Closes the open interface, as the scroller's own click does. A first queues its second, one per item. */
  close(): void {
    const closed = this.current;
    this.current = null;
    if (closed?.kind === "first" && !this.queue.some((each) => each.kind === "second" && each.item === closed.item)) {
      this.queue.push({ kind: "second", item: closed.item });
    }
  }

  /**
   * Breaks the open interface and the front of the queue, as a strong event does (e.g. a shot). A broken first still
   * queues its second.
   */
  breakOpen(): void {
    this.queue.shift();
    this.close();
  }

  /** Clears the open interface and the whole queue, as a call change or a ranged attack in flight does to a free scroller. */
  clear(): void {
    this.current = null;
    this.queue = [];
  }

  /** Returns whether both a note's and the tablet's seconds are queued, which guarantees one of them through a stall. */
  get guaranteed(): boolean {
    return new Set(this.queue.filter(({ kind }) => kind === "second").map(({ item }) => item)).size > 1;
  }

  /**
   * Breaks the front of the queue, as a strong event does during a stall, except a guaranteed second: the last queued
   * when `keepSecond`.
   */
  breakQueued(keepSecond: boolean): void {
    const seconds = this.queue.flatMap(({ kind }, i) => (kind === "second" ? [i] : []));
    const kept = keepSecond ? (seconds.at(-1) ?? -1) : -1;
    const broken = this.queue.findIndex((_, i) => i !== kept);
    if (broken !== -1) {
      this.queue.splice(broken, 1);
    }
  }

  /** Clears the queue except the prayers clicked after the tick, as a ranged hit fired then does during a stall. */
  clearQueuedThrough(tick: number): void {
    this.queue = this.queue.filter(({ clickedOn }) => clickedOn !== undefined && clickedOn > tick);
  }

  /** Reads a forcing item. The tablet only closes the open interface while its own second waits. */
  read(item: ForcingItem): void {
    this.close();
    if (item === "stone-tablet" && this.queue.some((each) => each.kind === "second" && each.item === item)) {
      return;
    }
    this.current = { kind: "first", item };
  }

  /** Opens the pet rock's chat interface in place of the open one. */
  openPetRock(): void {
    this.close();
    this.current = PET_ROCK;
  }

  /** Opens the shrink-me-quick's message box, ahead of the queue. */
  openShrinkBox(): void {
    this.close();
    this.current = SHRINK_BOX;
  }

  /** Opens BA's prayer message box, or queues one for each click while the player is busy. */
  clickPrayer(busy: boolean, tick: number): void {
    if (busy) {
      this.queue.push({ ...PRAYER_BOX, clickedOn: tick });
    } else {
      this.close();
      this.current = PRAYER_BOX;
    }
  }

  /**
   * Feels a locator orb, which closes what the scroller's queue opens next, as their own click would, so a first still
   * queues its second.
   */
  feelOrb(): void {
    this.orbClose = true;
  }

  /** Returns whether a locator orb closes the next interface the queue opens. */
  get orbPending(): boolean {
    return this.orbClose;
  }

  /** Drops a locator orb's close that a stall cut off. */
  clearOrbClose(): void {
    this.orbClose = false;
  }

  /**
   * Opens the front of the queue if nothing is open, as the scroller's queue runs. A locator orb then closes it, and
   * the queue runs again. A stall's prayers all open at its end, each closing the one before, which leaves the last box
   * up. Returns whether one is open.
   */
  process(): boolean {
    this.current ??= this.queue.shift() ?? null;
    this.openPrayers();
    if (this.orbClose) {
      this.orbClose = false;
      this.close();
      this.current = this.queue.shift() ?? null;
    }
    return this.current !== null;
  }

  private openPrayers(): void {
    const waiting = this.queue.some(({ kind }) => kind === "prayer");
    if (waiting) {
      this.queue = this.queue.filter(({ kind }) => kind !== "prayer");
      this.close();
    }
    if (waiting || this.current?.kind === "prayer") {
      this.current = PRAYER_BOX;
    }
  }
}
