import type { Tile } from "../sim/tile";

// longer values would wrap the signature over several lines
const MAX_LENGTH = 100;

export function isTile(value: unknown): value is Tile {
  return typeof value === "object" && value !== null && Object.keys(value).sort().join() === "x,y";
}

/** Returns the value as a script would write it, or null if it has no short form, e.g. for a function. */
export function valueText(value: unknown): string | null {
  const text = write(value);
  return text !== null && text.length <= MAX_LENGTH ? text : null;
}

function fieldName(key: string): string {
  return /^\w+$/.test(key) ? key : JSON.stringify(key);
}

function write(value: unknown): string | null {
  if (isTile(value)) {
    return `tile(${value.x}, ${value.y})`;
  }
  if (Array.isArray(value)) {
    const items = value.map(write);
    return items.includes(null) ? null : `[${items.join(", ")}]`;
  }
  if (typeof value === "object" && value !== null) {
    const fields = Object.entries(value).map(([key, field]) => ({ key: fieldName(key), text: write(field) }));
    return fields.some(({ text }) => text === null)
      ? null
      : `{ ${fields.map(({ key, text }) => `${key}: ${text}`).join(", ")} }`;
  }
  return ["number", "string", "boolean"].includes(typeof value) ? JSON.stringify(value) : null;
}
