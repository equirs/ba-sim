// Imports an arena collision dump from a RuneLite client log written by the ba-achievements CollisionLogger.
// Usage: node scripts/import-collision.mjs <client.log> <region id>
import { readFileSync, writeFileSync } from "node:fs";

const SIZE = 64;
// the logger drops the 8 rows south of the arena, matching BaSim's layout
const DUMP_Y_OFFSET = 8;
const DUMP_HEIGHT = 48;

const [logPath, region] = process.argv.slice(2);
if (!logPath || !region) {
  console.error("usage: import-collision.mjs <client.log> <region id>");
  process.exit(1);
}

const pattern = new RegExp(`collision region ${region} rotations \\[([0-9, ]*)\\] flags \\[([-0-9, ]+)\\]`);
const match = readFileSync(logPath, "utf8")
  .split("\n")
  .reverse()
  .map((line) => pattern.exec(line))
  .find(Boolean);
if (!match) {
  console.error(`no collision dump for region ${region} in ${logPath}`);
  process.exit(1);
}
if (match[1].trim() !== "0") {
  console.error(`region ${region} has rotated chunks (${match[1]}), which would also rotate the wall bits`);
  process.exit(1);
}

const dump = match[2].split(",").map(Number);
if (dump.length !== SIZE * DUMP_HEIGHT) {
  console.error(`expected ${SIZE * DUMP_HEIGHT} flags, got ${dump.length}`);
  process.exit(1);
}

// -1 marks unloaded tiles
const flags = new Array(SIZE * SIZE).fill(-1);
dump.forEach((flag, i) => {
  flags[i + DUMP_Y_OFFSET * SIZE] = flag;
});

const out = `src/sim/map/data/region-${region}.json`;
writeFileSync(out, JSON.stringify({ region: Number(region), size: SIZE, flags }) + "\n");
console.log(`wrote ${out}`);
