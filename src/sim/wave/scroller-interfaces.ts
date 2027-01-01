import type { ForcingItem } from "../items/items";

/**
 * An interface that holds the wave while the scroller has it up: a forcing item's first (e.g. the note itself), the
 * second it queues behind that (e.g. "The rest of the note has been destroyed by the fire."),
 * BA's prayer message box, the shrink-me-quick's message box, or the pet rock's chat interface, assumed to hold checks
 * like the others.
 */
export interface ScrollerInterface {
  readonly kind: "first" | "second" | "prayer" | "shrink" | "pet-rock";
  /** The forcing item that opened it, or null for the rest. */
  readonly item: ForcingItem | null;
}

/** Something that closes the player's interfaces. */
export type BreakEvent = "hit" | "poison" | "spray" | "death" | "shot" | "load" | "call-change";

/** An entry in a player's queue, which opens an interface or is an event that only closes the open one. */
export type QueueEntry = {
  /** Whether it closes the open interface to run, rather than waiting for the player to close it. */
  readonly strong: boolean;
  readonly runsOn: number;
} & (
  { readonly opens: ScrollerInterface; readonly event: null } | { readonly opens: null; readonly event: BreakEvent }
);

const PRAYER_BOX: ScrollerInterface = { kind: "prayer", item: null };
const SHRINK_BOX: ScrollerInterface = { kind: "shrink", item: null };
const PET_ROCK: ScrollerInterface = { kind: "pet-rock", item: null };

/**
 * A player's open interface and the queue behind it, which runs in the order things joined it. The scroller's holds the
 * wave's spawn checks while it has an interface. A forcing item's second joins as the item is read. It waits for the open
 * interface to close, while prayers, hits, penance deaths, cannon events and call changes close it. So an event only
 * closes the interfaces queued before it.
 */
export class ScrollerInterfaces {
  /** Runs when the open interface changes, with the one that closed and the one that opened. */
  onChange: ((closed: ScrollerInterface | null, opened: ScrollerInterface | null) => void) | null = null;
  private shown: ScrollerInterface | null = null;
  private queue: QueueEntry[] = [];

  get open(): ScrollerInterface | null {
    return this.shown;
  }

  private show(next: ScrollerInterface | null): void {
    const closed = this.shown;
    this.shown = next;
    if (closed !== next) {
      this.onChange?.(closed, next);
    }
  }

  /** Returns a copy to run ahead, which doesn't report its changes. */
  copy(): ScrollerInterfaces {
    const copy = new ScrollerInterfaces();
    copy.shown = this.shown;
    copy.queue = [...this.queue];
    return copy;
  }

  /** Returns everything waiting behind the open interface, in order. */
  get entries(): readonly QueueEntry[] {
    return this.queue;
  }

  /** Returns the interfaces waiting behind the open one, in order. An open first's own second doesn't count. */
  get queued(): readonly ScrollerInterface[] {
    const { shown } = this;
    const own = shown?.kind === "first" ? shown.item : null;
    return this.queue.flatMap(({ opens }) => {
      const ownSecond = own !== null && opens?.kind === "second" && opens.item === own;
      return opens === null || ownSecond ? [] : [opens];
    });
  }

  /** Returns whether an interface is open or queued, which holds the wave's spawn checks and death messages. */
  get holding(): boolean {
    return this.shown !== null || this.queue.some(({ opens }) => opens !== null);
  }

  /** Returns how many interfaces are up. A stall's queued prayer boxes open together, so they count as one. */
  get up(): number {
    const { queued } = this;
    const seconds = queued.filter(({ kind }) => kind === "second").length;
    const prayers = queued.length > seconds ? 1 : 0;
    return (this.shown === null ? 0 : 1) + seconds + prayers;
  }

  /** Closes the open interface, as the player's own click does. */
  close(): void {
    this.show(null);
  }

  /**
   * Queues an event that closes the open interface, e.g. a hit or a penance death. One that runs on a later tick, such as
   * an arrow in flight, closes everything that opens until then.
   */
  queueBreak(event: BreakEvent, runsOn: number): void {
    this.queue.push({ opens: null, event, strong: true, runsOn });
  }

  /**
   * Reads a forcing item and queues its second, one per item. The tablet only closes the open interface while its own
   * second waits.
   */
  read(item: ForcingItem): void {
    this.close();
    const waiting = this.queue.some(({ opens }) => opens?.kind === "second" && opens.item === item);
    if (waiting && item === "stone-tablet") {
      return;
    }
    if (!waiting) {
      this.queue.push({ opens: { kind: "second", item }, event: null, strong: false, runsOn: 0 });
    }
    this.show({ kind: "first", item });
  }

  /** Opens the pet rock's chat interface in place of the open one. */
  openPetRock(): void {
    this.show(PET_ROCK);
  }

  /** Opens the shrink-me-quick's message box, ahead of the queue. */
  openShrinkBox(): void {
    this.show(SHRINK_BOX);
  }

  /** Opens BA's prayer message box, or queues one for each click while the player is busy. */
  clickPrayer(busy: boolean): void {
    if (busy) {
      this.queue.push({ opens: PRAYER_BOX, event: null, strong: true, runsOn: 0 });
    } else {
      this.show(PRAYER_BOX);
    }
  }

  /**
   * Runs the queue until nothing more can run, and returns whether an interface is open. Any strong entry closes the open
   * interface first, and again when its place comes up, even if it runs on a later tick.
   */
  process(tick: number): boolean {
    if (this.queue.some(({ strong }) => strong)) {
      this.close();
    }
    while (this.runOnce(tick)) {
      // each pass can open an interface that the next one closes
    }
    return this.shown !== null;
  }

  // goes through the queue once and returns whether anything ran
  private runOnce(tick: number): boolean {
    const entries = this.queue;
    this.queue = entries.filter(({ opens, strong, runsOn }) => {
      if (strong) {
        this.close();
      }
      const runs = this.shown === null && runsOn <= tick;
      if (runs) {
        this.show(opens);
      }
      return !runs;
    });
    return this.queue.length < entries.length;
  }
}
