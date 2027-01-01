import { describe, expect, it } from "vitest";
import { type ScrollerInterface, ScrollerInterfaces } from "./scroller-interfaces";

// Each case replays what a main clicked and took in a recorded round, and expects the interfaces their client showed.

const NAMES = { "scrawled-note": "note", "translated-note": "note", "stone-tablet": "tablet" } as const;

function nameOf({ kind, item }: ScrollerInterface): string {
  return item === null ? kind : kind === "second" ? `${NAMES[item]} 2` : NAMES[item];
}

// a main's queue, with every interface that opens in `shown` and an "x" for each that closes
function recorded() {
  const queue = new ScrollerInterfaces();
  let shown: string[] = [];
  queue.onChange = (closed, opened) => {
    shown.push(...(closed === null ? [] : ["x"]), ...(opened === null ? [] : [nameOf(opened)]));
  };
  const take = () => {
    const taken = shown.join(" ");
    shown = [];
    return taken;
  };
  const note = () => queue.read("scrawled-note");
  const tablet = () => queue.read("stone-tablet");
  const run = (tick: number) => {
    queue.process(tick);
    return take();
  };
  // runs the queue as a shrink ends
  const endShrink = (tick: number) => {
    queue.openShrinkBox();
    return run(tick);
  };
  const prayers = (clicks: number) => Array.from({ length: clicks }, () => queue.clickPrayer(true));
  return { queue, note, tablet, run, take, endShrink, prayers };
}

describe("a main's logged interfaces", () => {
  it("lose the tablet and the note's second to one melee hit", () => {
    const { queue, note, tablet, run } = recorded();
    note();
    tablet();
    queue.queueBreak("hit", 73);
    expect(run(73)).toBe("note x tablet x note 2 x tablet 2");
  });

  it("lose a lone note and its second as a ranger fires", () => {
    const { queue, note, run } = recorded();
    note();
    queue.queueBreak("hit", 80);
    expect(run(79)).toBe("note x note 2 x");
  });

  it("lose a lone note and its second to a penance death", () => {
    const { queue, note, run } = recorded();
    note();
    queue.queueBreak("death", 173);
    expect(run(173)).toBe("note x note 2 x");
  });

  it("all close while an arrow is in flight, and keep the seconds queued on the tick it lands", () => {
    const { queue, note, tablet, run } = recorded();
    note();
    tablet();
    queue.queueBreak("hit", 100);
    expect(run(98)).toBe("note x tablet x note 2 x tablet 2 x");
    tablet();
    note();
    expect(run(100)).toBe("tablet x note x tablet 2");
    expect(queue.queued).toEqual([{ kind: "second", item: "scrawled-note" }]);
  });

  it("keep the tablet's second through a hit during a shrink", () => {
    const { queue, note, tablet, take, endShrink } = recorded();
    note();
    tablet();
    queue.close();
    take();
    queue.queueBreak("hit", 64);
    expect(endShrink(66)).toBe("shrink x note 2 x tablet 2");
  });

  it("all close when an arrow is still in flight as a shrink ends", () => {
    const { queue, note, tablet, take, endShrink } = recorded();
    note();
    tablet();
    queue.close();
    take();
    queue.queueBreak("hit", 41);
    expect(endShrink(40)).toBe("shrink x note 2 x tablet 2 x");
  });

  it("show every prayer clicked during a shrink over the call change, and keep the last", () => {
    const { queue, endShrink, prayers } = recorded();
    queue.queueBreak("call-change", 51);
    prayers(3);
    expect(endShrink(54)).toBe("shrink x prayer x prayer x prayer");
  });

  it("lose a prayer's box and the tablet's second behind it to a death after a cape", () => {
    const { queue, note, tablet, run, take, prayers } = recorded();
    note();
    tablet();
    queue.close();
    take();
    // the call change came due in the cape
    queue.queueBreak("call-change", 201);
    prayers(6);
    expect(run(207)).toBe("note 2 x prayer x prayer x prayer x prayer x prayer x prayer");
    queue.queueBreak("hit", 210);
    expect(run(210)).toBe("x tablet 2 x");
  });

  it("lose the prayers clicked before a shot, but not the ones after it", () => {
    const { queue, run, prayers } = recorded();
    prayers(3);
    queue.queueBreak("shot", 305);
    expect(run(305)).toBe("prayer x prayer x prayer x");
    queue.queueBreak("shot", 380);
    prayers(2);
    expect(run(381)).toBe("prayer x prayer");
  });
});
