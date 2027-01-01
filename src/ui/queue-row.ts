import type { Game } from "../sim/game";
import { itemName } from "../sim/log/target-label";
import { waveSeconds } from "../sim/wave/schedule";
import type { BreakEvent, ScrollerInterface } from "../sim/wave/scroller-interfaces";

const FEWEST_MARKS = 2;
const EVENT_NAMES: Readonly<Record<BreakEvent, string>> = {
  hit: "hit",
  poison: "poison",
  spray: "spray",
  death: "death",
  shot: "egg fired",
  load: "hopper loaded",
  "call-change": "call change",
};

/** How the Queue row draws the scroller's open interface or what's queued behind it. */
export interface QueueMark {
  readonly state: "empty" | "open" | "second" | "box" | "event" | "incoming";
  readonly title: string;
}

const EMPTY: QueueMark = { state: "empty", title: "No interface" };

/**
 * Returns a mark for the scroller's open interface and for what's queued behind it, with empty ones up to two. Events in
 * a row share a mark, since together they close the same interfaces as one.
 */
export function queueMarks({ schedule, ticks }: Game): QueueMark[] {
  const { open, entries } = schedule.interfaces;
  const marks: QueueMark[] = [];
  if (open !== null) {
    marks.push({ state: "open", title: `${interfaceName(open)} (open)` });
  }
  let events: BreakEvent[] = [];
  entries.forEach((entry, i) => {
    if (entry.event === null) {
      marks.push(interfaceMark(entry.opens));
      return;
    }
    events.push(entry.event);
    const next = entries[i + 1];
    if (next === undefined || next.event === null || next.runsOn > ticks || entry.runsOn > ticks) {
      marks.push(eventMark(events, entry.runsOn > ticks ? entry.runsOn : null));
      events = [];
    }
  });
  const missing = Math.max(0, FEWEST_MARKS - marks.length);
  return [...marks, ...Array.from({ length: missing }, () => EMPTY)];
}

function interfaceMark(opens: ScrollerInterface): QueueMark {
  return { state: opens.kind === "second" ? "second" : "box", title: interfaceName(opens) };
}

function eventMark(events: readonly BreakEvent[], runsOn: number | null): QueueMark {
  const names = [...new Set(events)].map((event) => {
    const count = events.filter((other) => other === event).length;
    return count === 1 ? EVENT_NAMES[event] : `${EVENT_NAMES[event]} ×${count}`;
  });
  const title = capitalized(names.join(", "));
  return runsOn === null
    ? { state: "event", title }
    : { state: "incoming", title: `${title} at ${waveSeconds(runsOn).toFixed(1)}s` };
}

function interfaceName({ kind, item }: ScrollerInterface): string {
  switch (kind) {
    case "first":
      return capitalized(itemName(item!));
    case "second":
      return `${capitalized(itemName(item!))} 2nd`;
    case "prayer":
      return "Prayer box";
    case "shrink":
      return "Shrink box";
    case "pet-rock":
      return "Pet rock";
  }
}

function capitalized(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/** Draws the marks in the row, reusing its elements. */
export function drawQueue(row: HTMLElement, marks: readonly QueueMark[]): void {
  while (row.children.length > marks.length) {
    row.lastElementChild!.remove();
  }
  while (row.children.length < marks.length) {
    const mark = document.createElement("span");
    mark.className = "queue__mark";
    row.append(mark);
  }
  marks.forEach(({ state, title }, i) => {
    const mark = row.children[i] as HTMLElement;
    mark.dataset.state = state;
    // setting it on every frame could keep the tooltip from showing
    if (mark.title !== title) {
      mark.title = title;
    }
  });
}
