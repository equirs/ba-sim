/** A field of the info a script exports, which its source spells as a string. */
export type Field = "id" | "name";

/** The place of a field's quoted string in a script's source, as offsets. */
export interface FieldRange {
  readonly start: number;
  readonly end: number;
}

// the first `field: "…"` or `field: '…'`, which scripts put in the info they export
function fieldPattern(field: Field): RegExp {
  return new RegExp(`\\b${field}\\s*:\\s*("(?:[^"\\\\\\n]|\\\\.)*"|'(?:[^'\\\\\\n]|\\\\.)*')`);
}

/** Returns the place of the field's first string in the source, or null if it has none. */
export function fieldRange(source: string, field: Field): FieldRange | null {
  const match = fieldPattern(field).exec(source);
  if (match === null) {
    return null;
  }
  const start = match.index + match[0].length - match[1]!.length;
  return { start, end: start + match[1]!.length };
}

/** Returns the source with the value in place of the field's string, or null if it has none. */
export function withField(source: string, field: Field, value: string): string | null {
  const range = fieldRange(source, field);
  return range === null ? null : source.slice(0, range.start) + JSON.stringify(value) + source.slice(range.end);
}

/** Returns an id made from the name (e.g. "My 75s" makes "my-75s"), with a number after it if the id is taken. */
export function idFor(name: string, taken: (id: string) => boolean): string {
  const base =
    name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "") || "script";
  let id = base;
  for (let n = 2; taken(id); n++) {
    id = `${base}-${n}`;
  }
  return id;
}
