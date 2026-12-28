// Plays every preset over seeds, prints each one's wave end times and script failures, and compares them with a saved run.
// Usage: npm run baseline -- <out.json> [seeds, default 40] [compare-with.json]
// OPTIONS adds game options as JSON (e.g. '{"collectorLevel":1}'), and POOL_SIZE sets the number of workers.
import { readFileSync, writeFileSync } from "node:fs";
import { waveSeconds } from "../src/sim/wave/schedule";
import { presetWave } from "../src/scripting/preset";
import { recordWave } from "../src/scripting/run/scripted-game";
import { PRESETS } from "../src/strategies/catalog";
import { isMainThread, runInPool, serveJobs } from "./pool";

interface PresetResult {
  readonly ends: number[];
  readonly failures: string[];
}

interface Job {
  readonly preset: number;
  readonly firstSeed: number;
  readonly lastSeed: number;
}
// enough work to outweigh handing it to a worker
const SEEDS_PER_JOB = 10;

function play({ preset: index, firstSeed, lastSeed }: Job): PresetResult {
  const preset = PRESETS[index]!;
  const result: PresetResult = { ends: [], failures: [] };
  for (let seed = firstSeed; seed <= lastSeed; seed++) {
    // the page's defaults, but with the attackers potted and the bones kit where the defender's script offers it
    const bonesKit = (preset.seats.defender?.script as { readonly bonesKit?: boolean } | undefined)?.bonesKit === true;
    const options = {
      wave: preset.wave,
      seed,
      hammerEquipped: true,
      defenderLevel: 5,
      runnerMovements: [],
      spawnCombatNpcs: true,
      attackersPotted: true,
      ...JSON.parse(process.env.OPTIONS ?? "{}"),
      bonesKit,
    };
    const recording = recordWave(options, presetWave(preset));
    result.ends.push(waveSeconds(recording.ticks));
    recording.failures.forEach(({ seat, failure }) => result.failures.push(`seed ${seed} ${seat}: ${failure.message}`));
  }
  return result;
}

function summary({ ends }: PresetResult) {
  const sorted = [...ends].sort((a, b) => a - b);
  const mean = ends.reduce((sum, end) => sum + end, 0) / ends.length;
  return { mean, median: sorted[sorted.length >> 1]!, worst: sorted.at(-1)! };
}

// how the ends moved from the saved run's, seed by seed
function comparison(now: PresetResult, before: PresetResult): string {
  const change = summary(now).mean - summary(before).mean;
  const slower = now.ends.filter((end, i) => end > (before.ends[i] ?? Infinity) + 1e-9).length;
  const faster = now.ends.filter((end, i) => end < (before.ends[i] ?? -Infinity) - 1e-9).length;
  return `(mean ${change >= 0 ? "+" : ""}${change.toFixed(2)}, ${slower} seeds slower, ${faster} faster)`;
}

function print(name: string, result: PresetResult, before: PresetResult | undefined): void {
  const { mean, median, worst } = summary(result);
  const times = `mean ${mean.toFixed(2)} median ${median.toFixed(1)} worst ${worst.toFixed(1)}`;
  const change = before === undefined ? "" : comparison(result, before);
  console.log(`${name.padEnd(18)} ${times}  failures ${result.failures.length}  ${change}`);
  result.failures.slice(0, 3).forEach((failure) => console.log(`    ${failure}`));
}

function jobsFor(seeds: number): Job[] {
  return PRESETS.flatMap((_, preset) =>
    Array.from({ length: Math.ceil(seeds / SEEDS_PER_JOB) }, (__, i) => ({
      preset,
      firstSeed: i * SEEDS_PER_JOB + 1,
      lastSeed: Math.min(seeds, (i + 1) * SEEDS_PER_JOB),
    })),
  );
}

async function main(): Promise<void> {
  const [out, seeds = "40", compareWith] = process.argv.slice(2);
  if (out === undefined) {
    throw new Error("Usage: npm run baseline -- <out.json> [seeds] [compare-with.json]");
  }
  const jobs = jobsFor(Number(seeds));
  const parts = await runInPool<Job, PresetResult>(new URL(import.meta.url), jobs);
  const results: Record<string, PresetResult> = {};
  parts.forEach((part, i) => {
    const preset = PRESETS[jobs[i]!.preset]!;
    const result = (results[`W${preset.wave} ${preset.name}`] ??= { ends: [], failures: [] });
    result.ends.push(...part.ends);
    result.failures.push(...part.failures);
  });
  writeFileSync(out, JSON.stringify(results, null, 1));

  const before: Record<string, PresetResult> = compareWith ? JSON.parse(readFileSync(compareWith, "utf8")) : {};
  for (const [name, result] of Object.entries(results)) {
    print(name, result, before[name]);
  }
}

if (isMainThread) {
  await main();
} else {
  serveJobs(play);
}
