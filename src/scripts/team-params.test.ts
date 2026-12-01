import { describe, expect, it } from "vitest";
import { MemoryStorage } from "../markers/memory-storage";
import type { ScriptInfo } from "../sim/scripting/script-info";
import { tile } from "../sim/tile";
import { formatParam, ParamStore, parseParam } from "./team-params";

const SECONDS = { kind: "seconds", label: "Stock click", default: 0.6 } as const;
const TILE = { kind: "tile", label: "Waiting tile", default: tile(30, 48) } as const;
const TOGGLE = { kind: "toggle", label: "Idle", default: false } as const;
const script = (id: string) => ({ id, params: { at: TILE, click: SECONDS, idle: TOGGLE } }) as unknown as ScriptInfo;

describe("parameter text", () => {
  it("parses times and tiles as typed", () => {
    expect(parseParam(SECONDS, " 1.2 ")).toBe(1.2);
    expect(parseParam(TILE, "40, 33")).toEqual(tile(40, 33));
    expect(parseParam(TILE, "(40,33)")).toEqual(tile(40, 33));
  });

  it("rejects blank or malformed text", () => {
    expect(parseParam(SECONDS, "")).toBeNull();
    expect(parseParam(SECONDS, "-0.6")).toBeNull();
    expect(parseParam(TILE, "40")).toBeNull();
  });

  it("formats values the way they parse back", () => {
    expect(parseParam(SECONDS, formatParam(2.4))).toBe(2.4);
    expect(parseParam(TILE, formatParam(tile(40, 33)))).toEqual(tile(40, 33));
  });
});

describe("ParamStore", () => {
  it("keeps a seat's values across page loads", () => {
    const storage = new MemoryStorage();
    new ParamStore(storage).set("collector", script("a"), "at", tile(1, 2));
    expect(new ParamStore(storage).load("collector", script("a"))).toEqual({ at: tile(1, 2) });
  });

  it("keeps a toggle, and drops a value that doesn't fit its kind", () => {
    const store = new ParamStore(new MemoryStorage());
    store.set("collector", script("a"), "idle", true);
    store.set("collector", script("a"), "click", true);
    expect(store.load("collector", script("a"))).toEqual({ idle: true });
  });

  it("keeps values to the seat and script they were typed for", () => {
    const store = new ParamStore(new MemoryStorage());
    store.set("collector", script("a"), "at", tile(1, 2));
    expect(store.load("healer", script("a"))).toEqual({});
    expect(store.load("collector", script("b"))).toEqual({});
  });

  it("keeps a script's values after the seat switches scripts", () => {
    const store = new ParamStore(new MemoryStorage());
    store.set("collector", script("a"), "idle", true);
    store.set("collector", script("b"), "idle", false);
    expect(store.load("collector", script("a"))).toEqual({ idle: true });
  });

  it("forgets a value set to null", () => {
    const store = new ParamStore(new MemoryStorage());
    store.set("collector", script("a"), "at", tile(1, 2));
    store.set("collector", script("a"), "click", 2.4);
    store.set("collector", script("a"), "at", null);
    expect(store.load("collector", script("a"))).toEqual({ click: 2.4 });
  });

  it("drops saved values that no longer fit the script", () => {
    const storage = new MemoryStorage();
    storage.setItem("ba-sim.script-params", JSON.stringify({ collector: { a: { at: 5, click: 1.2, gone: 3 } } }));
    expect(new ParamStore(storage).load("collector", script("a"))).toEqual({ click: 1.2 });
  });

  it("works without storage", () => {
    const store = new ParamStore(null);
    store.set("collector", script("a"), "at", tile(1, 2));
    expect(store.load("collector", script("a"))).toEqual({});
  });
});
