import type { Role } from "../sim/game";
import { SCRIPT_HELPERS } from "../sim/scripting/script-info";
import type { Format } from "../sim/scripting/module/core/api";

/** Returns the source of a new script for the role, wave and format, with the first id `taken` says is free. */
export function scriptTemplate(role: Role, wave: number, format: Format, taken: (id: string) => boolean): string {
  let n = 1;
  while (taken(idOf(role, n))) {
    n++;
  }
  const defender = role === "defender";
  const helper = SCRIPT_HELPERS[role];
  const api = defender ? "d" : role.charAt(0);
  const steps = defender
    ? ["yield* d.waitUntilTime(2.4);", "yield* d.stock();", "yield* d.walkTo(tile(36, 30));", "yield* d.drop(5);"]
    : role === "healer"
      ? ["yield* h.stockPoison();", "yield* h.walkTo(tile(44, 38));", "yield* h.feed(1);"]
      : [`yield* ${api}.walkTo(tile(30, 30));`];
  return [
    `import { ${helper}, tile } from "ba-sim";`,
    ``,
    `export default ${helper}({`,
    `  id: "${idOf(role, n)}",`,
    `  name: "My ${role}${n === 1 ? "" : ` ${n}`}",`,
    `  role: "${role}",`,
    `  waves: [${wave}],`,
    `  formats: ["${format}"],`,
    `  *run(${api}) {`,
    `    // each yield* waits for its step to finish; hover a member for its docs`,
    ...steps.map((step) => `    ${step}`),
    `  },`,
    `});`,
    ``,
  ].join("\n");
}

function idOf(role: Role, n: number): string {
  return n === 1 ? `my-${role}` : `my-${role}-${n}`;
}
