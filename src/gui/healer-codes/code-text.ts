/**
 * One way a healer's part of a call can go: the foods it needs, or "spam" until it dies, and its times. A healer with
 * alternatives (e.g. "2[63]/3[72]") has an entry for each.
 */
export interface CodeEntry {
  /** The healer's spawn order. */
  readonly healer: number;
  /** The fewest foods that fit, e.g. 1 for "1-3". */
  readonly need: number | "spam";
  /** In seconds, from "(t)": the time the last food lands at or after. */
  readonly after: number | null;
  /** In seconds, from "[t]": the time the rp, the line's first food, lands strictly before. */
  readonly by: number | null;
}

/** A piece of a healer's text: an entry's foods, "(t)" or "[t]", or the "/" before an alternative. */
export interface CodePart {
  readonly text: string;
  readonly entry: CodeEntry;
  readonly piece: "foods" | "after" | "by" | "or";
}

/** A healer's text in one call, in pieces. */
export type CodeCell = readonly CodePart[];

/** One call's healers, in spawn order. */
export type CodeLine = readonly CodeCell[];

/** A line of the code's text: a call's healers, or text such as restock steps. */
export type CodeRow =
  | { readonly kind: "call"; readonly call: number; readonly cells: CodeLine }
  | { readonly kind: "text"; readonly text: string };

/** A code as typed: its name, if the first line is text, and its other lines. */
export interface ParsedCode {
  readonly header: string | null;
  readonly rows: readonly CodeRow[];
}

// foods ("3", "spam" or "1-3") and optional times in either order, e.g. "3(21)", "5[66]" or "2[45](45)"
const AFTER = String.raw`\(\d+(?:\.\d+)?\)`;
const BY = String.raw`\[\d+(?:\.\d+)?\]`;
const ENTRY = new RegExp(String.raw`^(spam|\d+(?:-\d+)?)(?:(${AFTER})(${BY})?|(${BY})(${AFTER})?)?$`, "i");

/**
 * Parses a code with a line per call, split by line breaks or "//", and spaces between healers. A healer's alternatives
 * split by "/". A line starting with "+" continues the call above, after its foods. A line with any word that isn't a
 * healer's foods is text, which doesn't count as a call.
 */
export function parseCode(text: string): ParsedCode {
  const lines = text
    .split(/\n|\/\//)
    .map((line) => line.trim())
    .filter((line) => line !== "");
  let calls = 0;
  const rows = lines.map((line): CodeRow => {
    const continues = line.startsWith("+") && calls > 0;
    const tokens = (continues ? line.slice(1).trim() : line).split(/\s+/);
    if (!tokens.every((token) => token.split("/").every((option) => ENTRY.test(option)))) {
      return { kind: "text", text: line };
    }
    calls += continues ? 0 : 1;
    return { kind: "call", call: calls - 1, cells: tokens.map((token, i) => parseCell(token, i + 1)) };
  });
  const [first] = rows;
  return first?.kind === "text" ? { header: first.text, rows: rows.slice(1) } : { header: null, rows };
}

/** Returns the cell's entries, one per alternative. */
export function entriesOf(cell: CodeCell): CodeEntry[] {
  return [...new Set(cell.map(({ entry }) => entry))];
}

function parseCell(text: string, healer: number): CodeCell {
  return text.split("/").flatMap((option, i): CodePart[] => {
    const [, foods = "", afterFirst, bySecond, byFirst, afterSecond] = ENTRY.exec(option)!;
    const after = afterFirst ?? afterSecond;
    const by = byFirst ?? bySecond;
    const need = foods.toLowerCase() === "spam" ? "spam" : Number(foods.split("-")[0]);
    const seconds = (time: string | undefined) => (time === undefined ? null : Number(time.slice(1, -1)));
    const entry: CodeEntry = { healer, need, after: seconds(after), by: seconds(by) };
    return [
      ...(i === 0 ? [] : [{ text: "/", entry, piece: "or" } as const]),
      { text: foods, entry, piece: "foods" },
      ...(afterFirst === undefined ? [] : [{ text: afterFirst, entry, piece: "after" } as const]),
      ...(by === undefined ? [] : [{ text: by, entry, piece: "by" } as const]),
      ...(afterSecond === undefined ? [] : [{ text: afterSecond, entry, piece: "after" } as const]),
    ];
  });
}

/** Returns how many times the header's code takes the first call before the Stock-Up, e.g. 2 for "W10 2x (42 48 54)". */
export function openingTakes(header: string | null): number {
  const takes = header?.match(/\b(\d+)x\b/)?.[1];
  return takes === undefined ? 0 : Number(takes);
}
