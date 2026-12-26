import { FpsMeter } from "./fps-meter";
import { FrameLimiter } from "./frame-limiter";
import { IdlePage } from "./idle-page";

/**
 * The limit while the page is idle, which saves battery. The frames left keep animated textures moving and pick up
 * changes made without input (e.g. by the script editor's window).
 */
const IDLE_FPS = 20;

/** What the page does each frame. */
export interface PageFrames {
  /** Runs on every frame of the browser's, drawn or not, so a limit doesn't make ticks late. */
  readonly update: (now: number) => void;
  readonly draw: (now: number) => void;
  /** Whether the page changes without input, e.g. while playing. */
  readonly isBusy: () => boolean;
  /** Returns the most frames to draw a second, or null for no limit. */
  readonly limit: () => number | null;
}

export interface FrameRate {
  readonly fps: number;
  /** Whether a limit applies, the idle page's included. */
  readonly limited: boolean;
}

/** Draws the page's frames, up to a limit. */
export class FrameLoop {
  private readonly limiter = new FrameLimiter();
  private readonly meter = new FpsMeter();
  private readonly page: IdlePage;
  private limited = false;

  constructor(
    page: EventTarget,
    private readonly frames: PageFrames,
  ) {
    this.page = new IdlePage(page);
  }

  get rate(): FrameRate {
    return { fps: this.meter.fps, limited: this.limited };
  }

  start(): void {
    requestAnimationFrame((now) => {
      this.run(now);
      this.start();
    });
  }

  /** Runs one of the browser's frames. */
  run(now: number): void {
    const { update, draw, isBusy, limit } = this.frames;
    update(now);
    const limits = [limit(), this.page.isIdle(now, isBusy()) ? IDLE_FPS : null].filter((fps) => fps !== null);
    this.limited = limits.length > 0;
    if (this.limiter.draws(now, this.limited ? Math.min(...limits) : null)) {
      this.meter.add(now);
      draw(now);
    }
  }
}
