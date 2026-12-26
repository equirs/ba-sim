/** A project the sim credits. */
export interface Credit {
  readonly name: string;
  readonly author: string;
  readonly url: string;
  /** Null for a project that doesn't state a license. */
  readonly license: License | null;
}

interface License {
  readonly name: string;
  readonly url: string;
}

const GITHUB = "https://github.com";

// a project on GitHub, with its license file's path from the repo's page
function project(name: string, author: string, repo: string, license?: readonly [name: string, path: string]): Credit {
  const url = `${GITHUB}/${repo}`;
  return { name, author, url, license: license ? { name: license[0], url: `${url}/blob/${license[1]}` } : null };
}

const BSD = "BSD 2-Clause";

/** The projects whose features, data or behavior the sim was checked against or modeled on. */
export const REFERENCES: readonly Credit[] = [
  project("RuneLite", "Adam and contributors", "runelite/runelite", [BSD, "master/LICENSE"]),
  project("BaSim", "McLovin1981", "96jonesa/BaSim"),
  {
    name: "OSRS Wiki",
    author: "wiki editors",
    url: "https://oldschool.runescape.wiki/w/Barbarian_Assault",
    license: { name: "CC BY-NC-SA 3.0", url: "https://creativecommons.org/licenses/by-nc-sa/3.0/" },
  },
  project("cs2-scripts", "RuneStar", "RuneStar/cs2-scripts"),
  project("Ba Minigame", "BegOSRS", "SkylerPIlot/Ba-Minigame", [BSD, "master/LICENSE"]),
  project("BA Tiles", "McLovin1981", "96jonesa/ba-tiles", [BSD, "master/LICENSE"]),
  project("BA Call Highlight", "Rugg0064", "rugg0064/ba-call-highlight", [BSD, "master/LICENSE"]),
  project("AttackTimer", "ngraves95, Lexer747", "ngraves95/attacktimer", [BSD, "main/LICENSE"]),
  project("Crosshair Cursor", "Wilof, Gashtag", "Thomas-gonzalez/crosshair-cursor", [BSD, "master/LICENSE"]),
  project("Orb Hider", "wizguin", "wizguin/runelite-orb-hider", [BSD, "master/LICENSE"]),
  project("Path Marker", "GeChallengeM", "GeChallengeM/path-marker", [BSD, "master/LICENSE"]),
  project("Visual Metronome", "Vincent0955", "vincent0955/Visual-metronome", [BSD, "v2/LICENSE"]),
  {
    ...project("World Location", "Skretzo", "Skretzo/runelite-plugins", [BSD, "world-location/LICENSE"]),
    url: `${GITHUB}/Skretzo/runelite-plugins/tree/world-location`,
  },
];

/** The libraries and fonts that ship with the site. */
export const LIBRARIES: readonly Credit[] = [
  project("Three.js", "three.js authors", "mrdoob/three.js", ["MIT", "dev/LICENSE"]),
  project("Monaco Editor", "Microsoft", "microsoft/monaco-editor", ["MIT", "main/LICENSE.txt"]),
  project("quickjs-emscripten", "Jake Teton-Landis", "justjake/quickjs-emscripten", ["MIT", "main/LICENSE"]),
  project("Sucrase", "various contributors", "alangpierce/sucrase", ["MIT", "main/LICENSE"]),
  project("Ubuntu Sans", "Canonical", "canonical/Ubuntu-Sans-fonts", ["UFL 1.0", "main/LICENCE.txt"]),
];
