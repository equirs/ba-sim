import { describe, expect, it } from "vitest";
import { SCRIPTS } from "../../strategies/catalog";
import { parseCode } from "./code-text";

const codes = SCRIPTS.flatMap((info) =>
  "codes" in info
    ? (info.codes ?? []).flatMap((code) => [code.text, ...(code.swaps ?? []).map(({ text }) => text)])
    : [],
).map((text) => [text] as const);

describe("built-in healer codes", () => {
  it.each(codes)("names the wave and has a call: %s", (text) => {
    const { header, rows } = parseCode(text);
    expect(header).toMatch(/^W\d+( yolo| bad yolo| bad blue)?( alch)?( \d+x| reg)?( \(\d+( \d+)*\))?$/);
    expect(rows.some((row) => row.kind === "call")).toBe(true);
  });
});
