const FILES = import.meta.glob<string>(["../ba-sim/**/*.ts", "!../ba-sim/**/*.test.ts"], {
  query: "?raw",
  import: "default",
  eager: true,
});

/** The source of the "ba-sim" module's files, by path in the module (e.g. "core/tile.ts"). */
export const MODULE_FILES: Readonly<Record<string, string>> = Object.fromEntries(
  Object.entries(FILES).map(([path, source]) => [path.replace("../ba-sim/", ""), source]),
);
