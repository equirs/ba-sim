import type { Role } from "../sim/game";

/** Returns the source of a new script for the role and wave, with the first id `taken` says is free. */
export function scriptTemplate(role: Role, wave: number, taken: (id: string) => boolean): string {
  let n = 1;
  while (taken(idOf(role, n))) {
    n++;
  }
  const defender = role === "defender";
  const helper = defender ? "defenderScript" : "teammateScript";
  const api = defender ? "d" : role.charAt(0);
  const steps = defender
    ? ["yield* d.waitUntilTime(2.4);", "yield* d.stock();", "yield* d.walkTo(tile(36, 30));", "yield* d.dropCall(5);"]
    : [`yield* ${api}.walkTo(tile(30, 30));`];
  return [
    `import { ${helper}, tile } from "ba-sim";`,
    ``,
    `export default ${helper}({`,
    `  id: "${idOf(role, n)}",`,
    `  name: "My ${role}${n === 1 ? "" : ` ${n}`}",`,
    `  role: "${role}",`,
    `  waves: [${wave}],`,
    `  params: {},`,
    `  create() {`,
    `    return function* (${api}) {`,
    `      // each yield* waits for its step to finish; hover a member for its docs`,
    ...steps.map((step) => `      ${step}`),
    `    };`,
    `  },`,
    `});`,
    ``,
  ].join("\n");
}

function idOf(role: Role, n: number): string {
  return n === 1 ? `my-${role}` : `my-${role}-${n}`;
}
