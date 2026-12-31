// Turns a seeded wave into fixed choices for playFixed, keeping only the ones that matter.
// Usage: npm run fix-seed -- <preset> <wave> <seed or range, e.g. 1-60> [--note "a note" ...] [--end 72.0]
//   [--until 42.0] [--runners "s w"] [--unpotted]
// It looks for seeds with the notes and wave end given, and prints the simplest of the first few that still have them
// with fixed choices. Not every seed does, since most damage isn't recorded.
import { parseArgs } from "node:util";
import { presetWave } from "../src/scripting/preset";
import { words } from "../src/scripting/run/fixed-shorthand";
import { playFixed, type FixedWave } from "../src/scripting/run/play-fixed";
import type { SweepResult } from "../src/scripting/run/sweep";
import { waveSeconds, waveTick } from "../src/sim/wave/schedule";
import { preset } from "../src/strategies/catalog";
import { recordChoices } from "./fix-seed/record";
import { settle } from "./fix-seed/settle";
import { shrink } from "./fix-seed/shrink";

// how many seeds to simplify before picking the simplest
const CANDIDATES = 3;

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    until: { type: "string" },
    end: { type: "string" },
    runners: { type: "string", default: "" },
    unpotted: { type: "boolean", default: false },
    note: { type: "string", multiple: true, default: [] },
  },
});
const [name, wave, seeds] = positionals;
if (name === undefined || wave === undefined || seeds === undefined || (values.note.length === 0 && !values.end)) {
  throw new Error("give a preset, a wave, a seed or range, and a --note or --end to keep");
}

const team = presetWave(preset(name, Number(wave)));
const [first, last = first] = seeds.split("-").map(Number) as [number, number?];
const found: { readonly seed: number; readonly fixed: FixedWave }[] = [];
let matching = 0;
for (let seed = first; seed <= last && found.length < CANDIDATES; seed++) {
  const seeded = recordChoices({
    team,
    seed,
    runners: words(values.runners),
    until: values.until === undefined ? undefined : Number(values.until),
    potted: !values.unpotted,
  });
  if (!holds(seeded.result)) {
    continue;
  }
  matching++;
  const settled = settle(team, seeded.fixed);
  if (holds(settled.result)) {
    found.push({ seed, fixed: shrink(settled.fixed, plays) });
  }
}

const [simplest] = found
  .map((each) => ({ ...each, text: format(each.fixed) }))
  .sort((a, b) => a.text.length - b.text.length);
if (simplest === undefined) {
  console.log(`seeds that match: ${matching}, but none with fixed choices`);
} else {
  const { waveEndTick } = playFixed(team, simplest.fixed);
  const end = waveEndTick === null ? "doesn't end in time" : `ends at ${waveSeconds(waveEndTick).toFixed(1)}`;
  console.log(`from seed ${simplest.seed}, ${end}\n${simplest.text}`);
}

function holds({ notes, waveEndTick }: SweepResult): boolean {
  const hasNotes = values.note.every((note) => notes.some(({ label }) => label.includes(note)));
  return hasNotes && (values.end === undefined || waveEndTick === waveTick(Number(values.end)));
}

// a wave that needs a choice it can't make doesn't hold
function plays(fixed: FixedWave): boolean {
  try {
    return holds(playFixed(team, fixed));
  } catch {
    return false;
  }
}

// leaves out what's empty or the default
function format({ runners = "", potted, ...rest }: FixedWave): string {
  const isEmpty = (part: unknown) =>
    part === "" || (typeof part === "object" && part !== null && Object.keys(part).length === 0);
  const kept = Object.entries(rest).filter(([, part]) => !isEmpty(part));
  const parts = [...(words(runners).length > 0 ? [["runners", runners]] : []), ...kept];
  return JSON.stringify(Object.fromEntries([...parts, ...(potted === false ? [["potted", false]] : [])]), null, 2);
}
