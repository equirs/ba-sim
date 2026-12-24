import { describe, expect, it } from "vitest";
import { idFor, withField } from "./script-name";

describe("withField", () => {
  it("replaces the field's first string, quotes and escapes included", () => {
    const source = `export default collectorScript({ id: "c", name: 'Old \\'one\\'', params: { at: { name: "x" } } });`;
    expect(withField(source, "name", `New "one"`)).toBe(
      `export default collectorScript({ id: "c", name: "New \\"one\\"", params: { at: { name: "x" } } });`,
    );
    expect(withField(source, "id", "d")).toContain(`{ id: "d", name:`);
  });

  it("finds nothing in a script without the field", () => {
    expect(withField("export default info;", "name", "New")).toBeNull();
  });
});

describe("idFor", () => {
  it("makes an id from the name, numbered past taken ones", () => {
    const taken = new Set(["my-75s", "my-75s-2"]);
    expect(idFor("My 75s", (id) => taken.has(id))).toBe("my-75s-3");
    expect(idFor("!!", () => false)).toBe("script");
  });
});
