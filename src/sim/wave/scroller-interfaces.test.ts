import { describe, expect, it } from "vitest";
import { ScrollerInterfaces } from "./scroller-interfaces";

// a tick's clicks and events in order, after which the scroller's queue runs (RuneLite logs, 2026-11-19)
type Step = "note" | "tablet" | "orb" | "close" | "break";

function label(interfaces: ScrollerInterfaces): string | null {
  const { open } = interfaces;
  if (open === null) {
    return null;
  }
  const name = open.item === null ? "prayer" : open.item === "stone-tablet" ? "tablet" : "note";
  return open.kind === "second" ? `${name} 2` : name;
}

function tick(interfaces: ScrollerInterfaces, ...steps: Step[]): string | null {
  for (const step of steps) {
    if (step === "note") {
      interfaces.read("scrawled-note");
    } else if (step === "tablet") {
      interfaces.read("stone-tablet");
    } else if (step === "orb") {
      interfaces.close();
      interfaces.feelOrb();
    } else if (step === "close") {
      interfaces.close();
    } else {
      interfaces.breakOpen();
    }
  }
  interfaces.process();
  return label(interfaces);
}

// closes one interface a tick until none is left, as the logged Escape drains did
function drain(interfaces: ScrollerInterfaces): (string | null)[] {
  const shown = [];
  do {
    shown.push(tick(interfaces, "close"));
  } while (shown.at(-1) !== null);
  return shown;
}

describe("scroller interfaces", () => {
  it("stay open until something closes them, and a closed first shows its second", () => {
    const interfaces = new ScrollerInterfaces();
    expect(tick(interfaces, "note")).toBe("note");
    expect([tick(interfaces), tick(interfaces)]).toEqual(["note", "note"]);
    expect(drain(interfaces)).toEqual(["note 2", null]);
  });

  it("leave the tablet open with both seconds queued after a note and the tablet", () => {
    const interfaces = new ScrollerInterfaces();
    expect(tick(interfaces, "note", "tablet")).toBe("tablet");
    expect(drain(interfaces)).toEqual(["note 2", "tablet 2", null]);
  });

  it("move along without adding interfaces when the tablet is read again", () => {
    const interfaces = new ScrollerInterfaces();
    expect(tick(interfaces, "note", "tablet", "tablet")).toBe("note 2");
    expect(drain(interfaces)).toEqual(["tablet 2", null]);
    expect(tick(interfaces, "tablet", "tablet")).toBe("tablet 2");
    expect(drain(interfaces)).toEqual([null]);
  });

  it("cycle through the tablet and both seconds when a note and the tablet are read each tick", () => {
    const interfaces = new ScrollerInterfaces();
    const shown = Array.from({ length: 6 }, () => tick(interfaces, "note", "tablet"));
    expect(shown).toEqual(["tablet", "note 2", "tablet 2", "tablet", "note 2", "tablet 2"]);
  });

  it("leave only the tablet's second after a note, the tablet and a locator orb", () => {
    const interfaces = new ScrollerInterfaces();
    const shown = Array.from({ length: 3 }, () => tick(interfaces, "note", "tablet", "orb"));
    expect(shown).toEqual(["tablet 2", "tablet 2", "tablet 2"]);
    expect(interfaces.queued).toEqual([]);
  });

  it("queue a first's second when the orb closes the first, as the logged orb-first rhythm alternates", () => {
    const interfaces = new ScrollerInterfaces();
    tick(interfaces, "note");
    tick(interfaces, "close");
    expect(tick(interfaces, "orb", "note", "tablet")).toBe("note 2");
    expect(interfaces.queued.map(({ item }) => item)).toEqual(["stone-tablet"]);
    expect(tick(interfaces, "orb", "note", "tablet")).toBe("note 2");
    expect(interfaces.queued).toEqual([]);
  });

  it("keep the note's second up when a tick has only the orb and the note", () => {
    const interfaces = new ScrollerInterfaces();
    tick(interfaces, "note", "tablet", "orb");
    expect(tick(interfaces, "orb", "note")).toBe("note 2");
  });

  it("lose the open one and one queued to a break, while a broken first still queues its second", () => {
    const pair = new ScrollerInterfaces();
    tick(pair, "note", "tablet");
    expect([tick(pair, "break"), tick(pair, "break")]).toEqual(["tablet 2", null]);
    const seconds = new ScrollerInterfaces();
    tick(seconds, "note", "tablet", "tablet");
    expect(tick(seconds, "break")).toBeNull();
  });

  it("keep both seconds queued behind a stall started on the same tick", () => {
    const interfaces = new ScrollerInterfaces();
    interfaces.read("scrawled-note");
    interfaces.read("stone-tablet");
    interfaces.close();
    expect(interfaces.queued.map(({ item }) => item)).toEqual(["scrawled-note", "stone-tablet"]);
  });

  it("open one box for all the prayers clicked while busy, even after a break", () => {
    const interfaces = new ScrollerInterfaces();
    [1, 2, 3].forEach((clickedOn) => interfaces.clickPrayer(true, clickedOn));
    expect(interfaces.up).toBe(1);
    interfaces.breakQueued(false);
    expect(tick(interfaces)).toBe("prayer");
    expect(drain(interfaces)).toEqual([null]);
  });

  it("leave the tablet's second queued behind a stall's prayer box", () => {
    const interfaces = new ScrollerInterfaces();
    interfaces.read("scrawled-note");
    interfaces.read("stone-tablet");
    interfaces.close();
    interfaces.clickPrayer(true, 1);
    expect(tick(interfaces)).toBe("prayer");
    expect(drain(interfaces)).toEqual(["tablet 2", null]);
  });
});
