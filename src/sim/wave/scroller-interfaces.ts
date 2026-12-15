import type { ForcingItem } from "../items/items";

/**
 * An interface on the scroller: a forcing item's first (e.g. the note itself), the second it queues when the scroller
 * closes the first (e.g. "The rest of the note has been destroyed by the fire."), BA's prayer message box, or the pet
 * rock's chat interface, assumed to hold checks like the others (user).
 */
export interface ScrollerInterface {
  readonly kind: "first" | "second" | "prayer" | "pet-rock";
  /** The forcing item that opened it, or null for a prayer's box or the pet rock's chat interface. */
  readonly item: ForcingItem | null;
}

const PRAYER_BOX: ScrollerInterface = { kind: "prayer", item: null };
const PET_ROCK: ScrollerInterface = { kind: "pet-rock", item: null };

/**
 * The scroller's open interface and the queue behind it, which holds the wave's spawn checks while either has one (RuneLite
 * logs, 2026-11-19). An interface stays open until something closes it. When the scroller closes a forcing item's first,
 * its second joins the queue, but a strong event (e.g. a shot) breaks the first without queueing it.
 */
export class ScrollerInterfaces {
  private current: ScrollerInterface | null = null;
  private queue: ScrollerInterface[] = [];
  private orbClose = false;

  get open(): ScrollerInterface | null {
    return this.current;
  }

  /** Returns the queued interfaces in the order they open. */
  get queued(): readonly ScrollerInterface[] {
    return this.queue;
  }

  /** Returns whether an interface is open or queued, which holds the wave's spawn checks and death messages. */
  get holding(): boolean {
    return this.current !== null || this.queue.length > 0;
  }

  /** Closes the open interface, as the scroller's own click does. A first queues its second, one per item. */
  close(): void {
    const closed = this.current;
    this.current = null;
    if (closed?.kind === "first" && !this.queue.some((each) => each.kind === "second" && each.item === closed.item)) {
      this.queue.push({ kind: "second", item: closed.item });
    }
  }

  /** Breaks the open interface, as a strong event does (e.g. a shot), along with a queued prayer box. */
  breakOpen(): void {
    this.current = null;
    this.queue = this.queue.filter(({ kind }) => kind === "second");
  }

  /** Clears the open interface and the whole queue, as a call change does when no stall holds the queue (user). */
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

  /** Opens BA's prayer message box, or queues it while the scroller is busy, one at a time. */
  clickPrayer(busy: boolean): void {
    if (!busy) {
      this.close();
      this.current = PRAYER_BOX;
    } else if (!this.queue.includes(PRAYER_BOX)) {
      this.queue.push(PRAYER_BOX);
    }
  }

  /**
   * Feels a locator orb, which closes what the scroller's queue opens next, as their own click would, so a first still
   * queues its second (RuneLite logs, 2026-11-06 and 2026-11-19).
   */
  feelOrb(): void {
    this.orbClose = true;
  }

  /** Drops a locator orb's close that a stall cut off. */
  clearOrbClose(): void {
    this.orbClose = false;
  }

  /**
   * Opens the front of the queue if nothing is open, as the scroller's queue runs. A locator orb then closes it, and the
   * queue runs again. Returns whether one is open.
   */
  process(): boolean {
    this.current ??= this.queue.shift() ?? null;
    if (this.orbClose) {
      this.orbClose = false;
      this.close();
      this.current = this.queue.shift() ?? null;
    }
    return this.current !== null;
  }
}
