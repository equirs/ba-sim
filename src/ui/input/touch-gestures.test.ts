import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { LONG_PRESS_MS, TouchGestures, type TouchActions } from "./touch-gestures";

const at = (x: number, y: number) => ({ x, y });
const START = at(100, 100);

function touched(overrides: Partial<TouchActions> = {}) {
  const actions = {
    isMenuOpen: vi.fn(() => false),
    hover: vi.fn(),
    tap: vi.fn(),
    longPress: vi.fn(() => true),
    grab: vi.fn(() => false),
    pickUp: vi.fn(() => false),
    carry: vi.fn(),
    drop: vi.fn(),
    cancelHold: vi.fn(),
    scroll: vi.fn(() => false),
    dragCamera: vi.fn(),
    magnify: vi.fn(),
    ...overrides,
  };
  const gestures = new TouchGestures(actions);
  gestures.down(1, START, 0);
  return { actions, gestures };
}

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

describe("TouchGestures", () => {
  it("taps when a finger lifts near where it landed", () => {
    const { actions, gestures } = touched();
    gestures.move(1, at(106, 104), 50);
    gestures.up(1, at(106, 104), 80);
    expect(actions.tap).toHaveBeenCalledExactlyOnceWith(at(106, 104), 80);
    expect(actions.dragCamera).not.toHaveBeenCalled();
    expect(actions.hover).toHaveBeenLastCalledWith(null);
  });

  it("opens the menu once a finger rests, and keeps it open as the finger lifts", () => {
    const { actions, gestures } = touched();
    vi.advanceTimersByTime(LONG_PRESS_MS);
    expect(actions.longPress).toHaveBeenCalledExactlyOnceWith(START, LONG_PRESS_MS);
    gestures.up(1, START, 700);
    expect(actions.tap).not.toHaveBeenCalled();
  });

  it("picks the menu line a finger slides to after opening it", () => {
    const { actions, gestures } = touched();
    vi.advanceTimersByTime(LONG_PRESS_MS);
    vi.mocked(actions.isMenuOpen).mockReturnValue(true);
    gestures.move(1, at(100, 140), 600);
    expect(actions.pickUp).not.toHaveBeenCalled();
    gestures.up(1, at(100, 140), 700);
    expect(actions.tap).toHaveBeenCalledExactlyOnceWith(at(100, 140), 700);
  });

  it("picks an open menu's line where the finger lifts", () => {
    const { actions, gestures } = touched({ isMenuOpen: () => true });
    gestures.move(1, at(100, 160), 900);
    vi.advanceTimersByTime(LONG_PRESS_MS);
    gestures.up(1, at(100, 160), 900);
    expect(actions.longPress).not.toHaveBeenCalled();
    expect(actions.tap).toHaveBeenCalledExactlyOnceWith(at(100, 160), 900);
  });

  it("turns the camera with a drag, which never opens the menu", () => {
    const { actions, gestures } = touched();
    gestures.move(1, at(120, 100), 50);
    gestures.move(1, at(130, 95), 60);
    vi.advanceTimersByTime(LONG_PRESS_MS);
    gestures.up(1, at(130, 95), 600);
    expect(actions.dragCamera).toHaveBeenLastCalledWith(10, -5);
    expect(actions.longPress).not.toHaveBeenCalled();
    expect(actions.tap).not.toHaveBeenCalled();
  });

  it("drags an item moved before the menu opens", () => {
    const { actions, gestures } = touched({ pickUp: vi.fn(() => true) });
    gestures.move(1, at(100, 130), 200);
    vi.advanceTimersByTime(LONG_PRESS_MS);
    gestures.up(1, at(100, 150), 900);
    expect(actions.pickUp).toHaveBeenCalledExactlyOnceWith(START, 0);
    expect(actions.carry).toHaveBeenCalledWith(at(100, 130), 200);
    expect(actions.drop).toHaveBeenCalledExactlyOnceWith(at(100, 150), 900);
    expect(actions.longPress).not.toHaveBeenCalled();
  });

  it("scrolls a list with the finger", () => {
    const { actions, gestures } = touched({ scroll: vi.fn(() => true) });
    gestures.move(1, at(100, 50), 50);
    gestures.move(1, at(100, 8), 60);
    gestures.move(1, at(100, 100), 70);
    expect(vi.mocked(actions.scroll).mock.calls.map(([, notches]) => notches)).toEqual([0, 1, 1, -2]);
  });

  it("zooms by how far two fingers spread, then turns with the one left", () => {
    const { actions, gestures } = touched();
    gestures.down(2, at(200, 100), 10);
    gestures.move(2, at(300, 100), 20);
    expect(actions.magnify).toHaveBeenCalledExactlyOnceWith(2);
    gestures.up(1, START, 30);
    gestures.move(2, at(290, 100), 40);
    expect(actions.dragCamera).toHaveBeenCalledExactlyOnceWith(-10, 0);
    gestures.up(2, at(290, 100), 50);
    expect(actions.tap).not.toHaveBeenCalled();
  });

  it("ignores a second finger while the first holds an item", () => {
    const { actions, gestures } = touched({ pickUp: () => true });
    gestures.move(1, at(100, 130), 200);
    gestures.down(2, at(300, 300), 210);
    gestures.up(2, at(300, 300), 220);
    expect(actions.drop).not.toHaveBeenCalled();
    gestures.up(1, at(100, 150), 230);
    expect(actions.drop).toHaveBeenCalledOnce();
  });

  it("lets go of a held item when the touch is canceled", () => {
    const { actions, gestures } = touched({ grab: () => true });
    gestures.cancel();
    expect(actions.cancelHold).toHaveBeenCalledOnce();
    gestures.up(1, START, 100);
    expect(actions.drop).not.toHaveBeenCalled();
  });
});
