import { describe, expect, it } from "vitest";
import { entriesOf, openingTakes, parseCode, type CodeRow } from "./code-text";

const calls = (text: string) => parseCode(text).rows.flatMap((row) => (row.kind === "call" ? [row] : []));
const entries = (row: CodeRow | undefined) => (row?.kind === "call" ? row.cells.map((cell) => cell[0]!.entry) : []);

describe("parseCode", () => {
  it("splits calls by line breaks or //, and healers by spaces", () => {
    const [first, second] = calls("6 5 3(21) 4(27)\n0 0 0 0 spam spam // 1");
    expect(first!.cells[2]!.map(({ text }) => text)).toEqual(["3", "(21)"]);
    expect(entries(first)[2]).toEqual({ healer: 3, need: 3, after: 21, by: null });
    expect(entries(second)[5]).toEqual({ healer: 6, need: "spam", after: null, by: null });
    expect(calls("6 5\n0 0 // 1")).toHaveLength(3);
  });

  it("needs the fewest foods of a range", () => {
    const [line] = calls("9(27) 1-3");
    expect(entries(line).map((entry) => entry.need)).toEqual([9, 1]);
  });

  it("reads alternatives, each with its own times", () => {
    const [line] = calls("1(48)/0 2[63]/3[72]");
    const cell = line!.cells[1]!;
    expect(cell.map(({ text }) => text)).toEqual(["2", "[63]", "/", "3", "[72]"]);
    expect(entriesOf(cell).map(({ need, by }) => [need, by])).toEqual([
      [2, 63],
      [3, 72],
    ]);
  });

  it("takes a first text line as the name, and other text lines as typed between calls", () => {
    const { header, rows } = parseCode("W5 Cape 45\n3 7 4 6 8\n\nrestock 4 takes\n0 0 0 2 0");
    expect(header).toBe("W5 Cape 45");
    expect(rows.map((row) => row.kind)).toEqual(["call", "text", "call"]);
    expect(rows[1]).toEqual({ kind: "text", text: "restock 4 takes" });
    expect(rows[2]).toMatchObject({ call: 1 });
  });

  it("has no name when the first line is a call", () => {
    expect(parseCode("2 2 4").header).toBeNull();
  });

  it("reads a [t] after the foods, with any spaces between healers", () => {
    const [line] = calls("5[66]    6[66]    8[72]");
    expect(entries(line)[2]).toEqual({ healer: 3, need: 8, after: null, by: 72 });
  });

  it("reads a [t] before a (t)", () => {
    const [line] = calls("0 1 1(42) 2[45](45)");
    expect(entries(line)[3]).toEqual({ healer: 4, need: 2, after: 45, by: 45 });
    expect(line!.cells[3]!.map(({ text }) => text)).toEqual(["2", "[45]", "(45)"]);
  });

  it("continues the call above on a line starting with +, after its foods", () => {
    const { rows } = parseCode("9 1\n0 1 1\n4x restock\n+0 0 5[66]");
    expect(rows.map((row) => (row.kind === "call" ? row.call : row.text))).toEqual([0, 1, "4x restock", 1]);
    expect(entries(rows[3])[2]).toEqual({ healer: 3, need: 5, after: null, by: 66 });
    expect(rows[3]!.kind === "call" && rows[3]!.cells[0]![0]!.text).toBe("0");
  });
});

describe("openingTakes", () => {
  it("reads the takes before the Stock-Up from the header", () => {
    expect(openingTakes("W10 2x (42 48 54)")).toBe(2);
    expect(openingTakes("W10 alch reg (42 48 60)")).toBe(0);
    expect(openingTakes(null)).toBe(0);
  });
});
