// the first `name: "…"` or `name: '…'`, which scripts put in the info they export
const NAME = /\bname\s*:\s*("(?:[^"\\\n]|\\.)*"|'(?:[^'\\\n]|\\.)*')/;

/** The place of the script's name in its source, as offsets around the quoted string. */
export interface NameRange {
  readonly start: number;
  readonly end: number;
}

/** Returns the place of the first `name:` string in the source, or null if it has none. */
export function nameRange(source: string): NameRange | null {
  const match = NAME.exec(source);
  if (match === null) {
    return null;
  }
  const start = match.index + match[0].length - match[1]!.length;
  return { start, end: start + match[1]!.length };
}

/** Returns the source with the name in place of its `name:` string, or null if it has none. */
export function renamed(source: string, name: string): string | null {
  const range = nameRange(source);
  return range === null ? null : source.slice(0, range.start) + JSON.stringify(name) + source.slice(range.end);
}
