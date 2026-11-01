import { describe, expect, it } from "vitest";
import { renamed } from "./script-name";

describe("renamed", () => {
  it("replaces the first name string, quotes and escapes included", () => {
    const source = `export default teammateScript({ id: "c", name: 'Old \\'one\\'', params: { at: { name: "x" } } });`;
    expect(renamed(source, `New "one"`)).toBe(
      `export default teammateScript({ id: "c", name: "New \\"one\\"", params: { at: { name: "x" } } });`,
    );
  });

  it("finds nothing in a script without a name string", () => {
    expect(renamed("export default info;", "New")).toBeNull();
  });
});
