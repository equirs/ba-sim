import { describe, expect, it } from "vitest";
import { readPage } from "../../../html-includes.js";
import { DEFAULT_DISPLAY } from "./display-defaults";
import { DISPLAY_TOGGLES } from "./settings-panel";

const page = readPage("index.html");

describe("index.html settings", () => {
  // saving keys fields by name, so a second field of a name would overwrite the first's saved value
  it("gives each setting field its own name", () => {
    const names = [...page.matchAll(/<(?:input|select|textarea)\b[^>]*\bdata-setting="([^"]+)"/g)].map(
      ([, name]) => name,
    );
    expect(names.length).toBeGreaterThan(0);
    expect(names.filter((name, i) => names.indexOf(name) !== i)).toEqual([]);
  });

  it.each(Object.entries(DISPLAY_TOGGLES))("starts %s as the default display does", (setting, option) => {
    const [field] = new RegExp(`<input\\b[^>]*\\bdata-setting="${setting}"[^>]*>`).exec(page)!;
    expect(/\schecked\b/.test(field)).toBe(DEFAULT_DISPLAY[option]);
  });
});
