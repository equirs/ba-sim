import { formatMisses, parseMisses, words } from "../../src/scripting/run/fixed-shorthand";
import type { FixedWave } from "../../src/scripting/run/play-fixed";
import type { ChoosingKind } from "../../src/sim/rolls/fixed-choices";
import { NPC_PARTS, withNpc } from "./settle";

/** Removes choices one at a time for as long as `holds` passes, so only the ones that matter are left. */
export function shrink(start: FixedWave, holds: (fixed: FixedWave) => boolean): FixedWave {
  let fixed = start;
  for (let changed = true; changed;) {
    changed = false;
    for (let smaller = nextSmaller(fixed, holds); smaller !== null; smaller = nextSmaller(fixed, holds)) {
      fixed = smaller;
      changed = true;
    }
  }
  return fixed;
}

function nextSmaller(fixed: FixedWave, holds: (fixed: FixedWave) => boolean): FixedWave | null {
  for (const smaller of smallerWaves(fixed)) {
    if (holds(smaller)) {
      return smaller;
    }
  }
  return null;
}

// every wave with one thing removed, the largest pieces first
function* smallerWaves(fixed: FixedWave): Generator<FixedWave> {
  const npcs = (Object.keys(NPC_PARTS) as ChoosingKind[]).flatMap((kind) =>
    Object.entries(fixed[NPC_PARTS[kind]] ?? {}).map(([id, text]) => ({ kind, id: Number(id), choices: words(text) })),
  );
  for (const [role, calls] of Object.entries(fixed.calls ?? {}) as [string, string][]) {
    yield { ...fixed, calls: Object.fromEntries(Object.entries(fixed.calls!).filter(([other]) => other !== role)) };
    if (words(calls).length > 1) {
      yield { ...fixed, calls: { ...fixed.calls, [role]: words(calls).slice(0, -1).join(" ") } };
    }
  }
  for (const { kind, id } of npcs) {
    yield withNpc(fixed, kind, id, []);
  }
  yield* fewerMoves(fixed);
  yield* fewerMisses(fixed);
  for (const { kind, id, choices } of npcs) {
    yield* fewerChoices(choices).map((fewer) => withNpc(fixed, kind, id, fewer));
  }
}

function* fewerMoves(fixed: FixedWave): Generator<FixedWave> {
  const runners = words(fixed.runners ?? "");
  if (runners.at(-1) === "s") {
    yield { ...fixed, runners: runners.slice(0, -1).join(" ") };
  }
  for (const [i, moves] of runners.entries()) {
    if (moves !== "s") {
      yield { ...fixed, runners: replaced(runners, i, "s").join(" ") };
      yield { ...fixed, runners: replaced(runners, i, moves.slice(0, -1) || "s").join(" ") };
    }
  }
}

function* fewerMisses(fixed: FixedWave): Generator<FixedWave> {
  const misses = parseMisses(fixed.misses ?? "");
  if (misses.length > 0) {
    yield { ...fixed, misses: "" };
  }
  for (const i of misses.keys()) {
    yield { ...fixed, misses: formatMisses(misses.filter((_, other) => other !== i)) };
  }
}

// drops the later half, the last choice or one roam, or starts a roam as soon as the npc is idle
function fewerChoices(choices: readonly string[]): string[][] {
  const roams = choices.flatMap((choice, i) => (choice.includes("(") ? [i] : []));
  return [
    choices.slice(0, Math.floor(choices.length / 2)),
    choices.slice(0, -1),
    ...roams.map((i) => choices.filter((_, other) => other !== i)),
    ...roams
      .filter((i) => !choices[i]!.startsWith("("))
      .map((i) => replaced(choices, i, choices[i]!.replace(/^[\d.]+/, ""))),
  ];
}

function replaced(list: readonly string[], at: number, by: string): string[] {
  return list.map((word, i) => (i === at ? by : word));
}
