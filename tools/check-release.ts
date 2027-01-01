// Stops a deploy unless the commit has its version's tag and nothing is uncommitted, so the live site matches a release.
import { execFileSync } from "node:child_process";
import { version } from "../package.json";

const git = (...args: string[]) => execFileSync("git", args, { encoding: "utf8" }).trim();

const problems: string[] = [];
if (git("status", "--porcelain") !== "") {
  problems.push("There are uncommitted changes.");
}
if (!git("tag", "--points-at", "HEAD").split("\n").includes(`v${version}`)) {
  problems.push(`This commit isn't tagged v${version}. Run \`npm version minor\` or \`npm version patch\` first.`);
}
if (problems.length > 0) {
  console.error(`Not deploying:\n- ${problems.join("\n- ")}`);
  process.exit(1);
}
