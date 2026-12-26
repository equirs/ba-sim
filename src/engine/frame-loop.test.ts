import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { FrameLoop } from "./frame-loop";

let refreshRate: number;
let now: number;
let page: EventTarget;
let busy: boolean;
let limit: number | null;
let updates: number;
let draws: number;
let loop: FrameLoop;

function send(type: string, code?: string): void {
  page.dispatchEvent(Object.assign(new Event(type), { code }));
}

function runFrame(): void {
  loop.run(now);
  now += 1000 / refreshRate;
}

// returns how many frames are drawn in the time
function drawnIn(seconds: number): number {
  const before = draws;
  for (let i = 0; i < seconds * refreshRate; i++) {
    runFrame();
  }
  return draws - before;
}

beforeEach(() => {
  refreshRate = 60;
  now = 0;
  vi.spyOn(performance, "now").mockImplementation(() => now);
  page = new EventTarget();
  busy = true;
  limit = null;
  updates = 0;
  draws = 0;
  loop = new FrameLoop(page, {
    update: () => updates++,
    draw: () => draws++,
    isBusy: () => busy,
    limit: () => limit,
  });
});

afterEach(() => vi.restoreAllMocks());

describe("frame limit", () => {
  it("draws every frame without a limit", () => {
    expect(drawnIn(5)).toBe(300);
    expect(loop.rate).toEqual({ fps: 60, limited: false });
  });

  it.each([
    [60, 50],
    [60, 30],
    [60, 7],
    [144, 50],
    [144, 60],
    [60, 1],
  ])("averages the limit on a %i Hz screen limited to %i", (hertz, fps) => {
    refreshRate = hertz;
    limit = fps;
    drawnIn(3);
    expect(Math.abs(drawnIn(10) - fps * 10)).toBeLessThanOrEqual(1);
    expect(Math.abs(loop.rate.fps - fps)).toBeLessThanOrEqual(1);
    expect(loop.rate.limited).toBe(true);
  });

  it("draws every frame when the limit is the screen's own rate, though frames come unevenly", () => {
    limit = 60;
    const jitter = [0, 1.5, -1.5, 0.7, -0.9];
    drawnIn(1);
    const before = draws;
    for (let i = 0; i < 300; i++) {
      loop.run(now + jitter[i % jitter.length]!);
      now += 1000 / 60;
    }
    expect(draws - before).toBeGreaterThanOrEqual(299);
  });

  it("updates on the frames it doesn't draw", () => {
    limit = 1;
    drawnIn(5);
    expect(updates).toBe(300);
    expect(draws).toBeLessThan(10);
  });

  it("applies a raised limit at once", () => {
    limit = 1;
    drawnIn(3);
    limit = null;
    expect(drawnIn(1)).toBe(60);
  });
});

describe("idle page", () => {
  beforeEach(() => {
    drawnIn(1);
    busy = false;
  });

  it("draws 20 frames a second after 2 seconds without input", () => {
    expect(drawnIn(1.9)).toBe(114);
    drawnIn(1.1);
    expect(Math.abs(drawnIn(5) - 100)).toBeLessThanOrEqual(1);
    expect(loop.rate).toEqual({ fps: 20, limited: true });
  });

  it.each(["pointermove", "keydown", "change", "resize"])("draws the next frame after %s", (type) => {
    drawnIn(5);
    send(type);
    expect(drawnIn(1)).toBe(60);
  });

  it.each([
    ["pointerdown", "pointerup"],
    ["keydown", "keyup"],
  ])("draws every frame between %s and %s", (down, up) => {
    send(down, "ArrowLeft");
    expect(drawnIn(5)).toBe(300);
    send(up, "ArrowLeft");
    drawnIn(3);
    expect(drawnIn(1)).toBeLessThan(25);
  });

  it("forgets held keys when the window loses focus", () => {
    send("keydown", "ArrowLeft");
    send("blur");
    drawnIn(3);
    expect(drawnIn(1)).toBeLessThan(25);
  });

  it("keeps a limit lower than its own", () => {
    limit = 5;
    drawnIn(4);
    expect(Math.abs(drawnIn(5) - 25)).toBeLessThanOrEqual(1);
  });
});
