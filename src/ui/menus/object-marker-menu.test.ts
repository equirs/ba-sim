import { describe, expect, it } from "vitest";
import { ObjectMarkers } from "../../markers/object-markers";
import type { MenuEntry } from "./context-menu";
import type { MenuOption } from "./menu-options";
import { addObjectMarkers, type ObjectMarking } from "./object-marker-menu";

const at = { x: 0, y: 0 };
const TRAP = { kind: "trap", trap: "east" } as const;
const target = { name: "Trap", kind: "object" } as const;
const examine: MenuOption = { action: "Examine", target, command: null, examined: TRAP };
const walk: MenuOption = { action: "Walk here", target: null, command: null };

const marking = (marks = new ObjectMarkers(null)): ObjectMarking => ({
  marks,
  region: 1,
  newColors: () => ({ borderColor: "#FFFFFF00", fillColor: null }),
});

const entriesOf = (options: readonly MenuOption[]): MenuEntry[] =>
  options.map(({ action, target: shown }) => ({ action, target: shown, select: () => {} }));

describe("addObjectMarkers", () => {
  it("puts Mark object above an object's Examine", () => {
    const options = [walk, examine];
    const entries = entriesOf(options);
    const objects = marking();
    addObjectMarkers(entries, options, objects, at);
    expect(entries.map(({ action }) => action)).toEqual(["Walk here", "Mark object", "Examine"]);
    entries[1]!.select();
    expect(objects.marks.markOf(1, TRAP)?.name).toBe("Trap");
  });

  it("lists Unmark and the color and style submenus for a marked object", () => {
    const objects = marking();
    objects.marks.toggle(1, TRAP, "Trap", objects.newColors());
    const entries = entriesOf([examine]);
    addObjectMarkers(entries, [examine], objects, at);
    expect(entries.map(({ action }) => action)).toEqual([
      "Unmark object",
      "Mark border color",
      "Mark fill color",
      "Mark style",
      "Examine",
    ]);
    // the yellow in use, then RuneLite's defaults up to five
    expect(entries[1]!.submenu?.map(({ actionColor }) => actionColor)).toEqual([
      "#ffff00",
      "#ff0000",
      "#00ff00",
      "#0000ff",
      "#ff00ff",
      undefined,
    ]);
    entries[2]!.submenu![0]!.select();
    expect(objects.marks.markOf(1, TRAP)?.fillColor).toBe("#15FF0000");
    entries[3]!.submenu![1]!.select();
    expect(objects.marks.markOf(1, TRAP)?.styles).toEqual(["outline"]);
  });

  it("leaves other Examine lines alone", () => {
    const runner: MenuOption = { ...examine, examined: { kind: "runner", id: 1 } };
    const entries = entriesOf([runner]);
    addObjectMarkers(entries, [runner], marking(), at);
    expect(entries).toHaveLength(1);
  });
});
