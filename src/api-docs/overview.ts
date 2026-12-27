import { Comment, type CommentDisplayPart, type ProjectReflection } from "typedoc";

// the text on the docs' first page, where [name] links to a package or a type of the core package
const OVERVIEW = `TypeScript module for creating scripted BA players. Scripts start from the core [ba-sim], which dictates what
each role does ([AttackerApi], [CollectorApi], [HealerApi], [DefenderApi]) and how scripted players see the game
([GameView]). [ba-sim/mechanics] contains game mechanic constants, e.g. how long each stall lasts. See [ba-sim/tiles] for
common tiles, and [ba-sim/tiles/w10] for tiles exclusive to wave 10. Times are in seconds on the wave timer, except
that names ending in "Tick", "Ticks" or "On" are in ticks. The core APIs form the building blocks for more
involved utilities found in the \`ba-sim/utils\` packages. Consult the preset scripts for examples.`;

const CORE = "ba-sim";
const LINK = /\[([^\]]+)\]/;

/** Describes how the packages divide the API, above their list on the docs' first page. */
export function addOverview(project: ProjectReflection): void {
  const parts = OVERVIEW.split(LINK).map((text, i): CommentDisplayPart => {
    if (i % 2 === 0) {
      return { kind: "text", text };
    }
    const module = project.getChildByName([text]);
    const target = module ?? project.getChildByName([CORE, text]);
    if (target === undefined) {
      throw new Error(`The API overview links to ${text}, which the docs don't have`);
    }
    return { kind: "inline-tag", tag: module === undefined ? "@link" : "@linkcode", text, target };
  });
  project.comment = new Comment(parts);
}
