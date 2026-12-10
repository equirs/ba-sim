import type { Point } from "../../render/camera";
import { SCROLLBAR_WIDTH, scrollbarThumb, type ScrollbarPlace } from "../scrollbar";

// client scripts 32, 33 and 36: a held arrow scrolls 4 pixels each client cycle, and a wheel notch 45
const ARROW_STEP = 4;
const WHEEL_STEP = 45;
const CYCLE_MS = 20;

/** Where the chat's scrollbar is, and how tall its lines' layer is. */
export type ChatScrollbar = Pick<ScrollbarPlace, "x" | "y" | "height">;

/**
 * The chat's scroll in pixels up from the bottom, which new messages leave as it is, as the client's chatbox rebuild
 * keeps it. The arrows scroll while held, a press on the track picks the thumb up by its middle, and the thumb drags.
 */
export class ChatScroll {
  private up = 0;
  private scrollHeight = 0;
  // how far below the thumb's top the pointer holds it, while it drags
  private grab: number | null = null;
  private held: { readonly direction: -1 | 1; next: number } | null = null;

  constructor(
    private readonly viewHeight: number,
    private readonly bar: () => ChatScrollbar,
  ) {}

  /** Sets the height of all the chat's lines, as its messages change. */
  setScrollHeight(height: number): void {
    this.scrollHeight = Math.max(height, this.viewHeight);
    this.up = Math.min(this.up, this.maxScroll());
  }

  /** Returns how many pixels the lines are scrolled up from the bottom. */
  get scrolledUp(): number {
    return this.up;
  }

  /** Returns the scrollbar's place at the scroll. */
  place(bar: ChatScrollbar = this.bar()): ScrollbarPlace {
    const max = this.maxScroll();
    return { ...bar, scrollHeight: this.scrollHeight, position: max === 0 ? 1 : (max - this.up) / max };
  }

  /** Scrolls by wheel notches, where a positive one scrolls down. */
  wheel(notches: number): void {
    this.scrollTo(this.scrollY() + notches * WHEEL_STEP);
  }

  /**
   * Presses the scrollbar at the point, if it covers it, and returns whether it does. An arrow starts scrolling, and a
   * press on the track picks the thumb up by its middle.
   */
  press(at: Point, now: number): boolean {
    const bar = this.bar();
    const { x, y, height } = bar;
    if (at.x < x || at.x >= x + SCROLLBAR_WIDTH || at.y < y || at.y >= y + height) {
      return false;
    }
    const arrow = arrowAt(bar, at);
    if (arrow !== null) {
      this.held = { direction: arrow, next: now };
      this.hold(at, now);
      return true;
    }
    const thumb = scrollbarThumb(this.place(bar));
    const onThumb = at.y >= thumb.y && at.y < thumb.y + thumb.height;
    this.grab = onThumb ? at.y - thumb.y : Math.floor(thumb.height / 2);
    this.drag(at);
    return true;
  }

  /** Moves a dragged thumb with the pointer (client script 35). */
  drag(at: Point): void {
    if (this.grab === null) {
      return;
    }
    const bar = this.bar();
    const thumb = scrollbarThumb(this.place(bar));
    const free = bar.height - 2 * SCROLLBAR_WIDTH - thumb.height;
    const offset = at.y - this.grab - (bar.y + SCROLLBAR_WIDTH);
    this.scrollTo(Math.trunc((offset * this.maxScroll()) / Math.max(1, free)));
  }

  /** Scrolls a held arrow a step for each client cycle until now that the pointer is on it. */
  hold(pointer: Point | null, now: number): void {
    if (this.held === null || now < this.held.next) {
      return;
    }
    const cycles = Math.floor((now - this.held.next) / CYCLE_MS) + 1;
    this.held.next += cycles * CYCLE_MS;
    if (pointer !== null && arrowAt(this.bar(), pointer) === this.held.direction) {
      this.scrollTo(this.scrollY() + this.held.direction * cycles * ARROW_STEP);
    }
  }

  release(): void {
    this.grab = null;
    this.held = null;
  }

  // the client's scroll, in pixels down from the top
  private scrollY(): number {
    return this.maxScroll() - this.up;
  }

  private scrollTo(scrollY: number): void {
    const max = this.maxScroll();
    this.up = max - Math.min(Math.max(scrollY, 0), max);
  }

  private maxScroll(): number {
    return this.scrollHeight - this.viewHeight;
  }
}

// the arrow at the point on the scrollbar: -1 for up, 1 for down
function arrowAt({ x, y, height }: ChatScrollbar, at: Point): -1 | 1 | null {
  if (at.x < x || at.x >= x + SCROLLBAR_WIDTH) {
    return null;
  }
  if (at.y >= y && at.y < y + SCROLLBAR_WIDTH) {
    return -1;
  }
  return at.y >= y + height - SCROLLBAR_WIDTH && at.y < y + height ? 1 : null;
}
