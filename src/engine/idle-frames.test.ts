import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { IdleFrames } from "./idle-frames";

const FRAMES_PER_SECOND = 60;

let page: EventTarget;
let frames: IdleFrames;
let now: number;

function send(type: string, code?: string): void {
  page.dispatchEvent(Object.assign(new Event(type), { code }));
}

// returns how many frames are drawn in the time
function drawn(ms: number, busy = false): number {
  let count = 0;
  for (let i = 0; i < (ms * FRAMES_PER_SECOND) / 1000; i++) {
    count += frames.draws(now, busy) ? 1 : 0;
    now += 1000 / FRAMES_PER_SECOND;
  }
  return count;
}

describe("IdleFrames", () => {
  beforeEach(() => {
    now = 0;
    vi.spyOn(performance, "now").mockImplementation(() => now);
    page = new EventTarget();
    frames = new IdleFrames(page);
  });

  afterEach(() => vi.restoreAllMocks());

  it("draws every frame while playing", () => {
    expect(drawn(5000, true)).toBe(300);
  });

  it("draws about 20 frames a second once paused without input", () => {
    drawn(5000, true);
    expect(drawn(1900)).toBe(114);
    drawn(200);
    expect(drawn(1000)).toBeCloseTo(20, -0.5);
  });

  it("draws the next frame after input", () => {
    drawn(5000);
    for (const type of ["pointermove", "keydown", "change", "resize"]) {
      frames.draws(now, false);
      now += 1;
      expect(frames.draws(now, false)).toBe(false);
      send(type);
      expect(frames.draws(now, false)).toBe(true);
      send("keyup");
      drawn(5000);
    }
  });

  it("draws every frame while a key or button is held", () => {
    for (const [down, up] of [
      ["pointerdown", "pointerup"],
      ["keydown", "keyup"],
    ] as const) {
      send(down, "ArrowLeft");
      expect(drawn(5000)).toBe(300);
      send(up, "ArrowLeft");
      drawn(3000);
      expect(drawn(1000)).toBeLessThan(25);
    }
  });

  it("forgets held keys when the window loses focus", () => {
    send("keydown", "ArrowLeft");
    send("blur");
    drawn(3000);
    expect(drawn(1000)).toBeLessThan(25);
  });
});
