import { describe, expect, it, vi } from "vitest";
import type { ObjectDump } from "../models/client-dump";
import { GroundDetail } from "./ground-detail";

const REGION = 7509;
const PEBBLES: ObjectDump = { kind: "ground", id: 20169, rotation: 0, x: 64, y: 64, z: 0, orientation: 0 };

describe("GroundDetail", () => {
  it("loads nothing in low detail", () => {
    const load = vi.fn(async () => [PEBBLES]);
    expect(new GroundDetail(load).shown(REGION, true)).toEqual([]);
    expect(load).not.toHaveBeenCalled();
  });

  it("loads a region once and shows it from then on", async () => {
    const load = vi.fn(async () => [PEBBLES]);
    const detail = new GroundDetail(load);
    expect(detail.shown(REGION, false)).toEqual([]);
    expect(detail.shown(REGION, false)).toEqual([]);
    await vi.waitFor(() => expect(detail.shown(REGION, false)).toEqual([PEBBLES]));
    expect(detail.shown(REGION, true)).toEqual([]);
    expect(load).toHaveBeenCalledExactlyOnceWith(REGION);
  });

  it("shows none without an export", async () => {
    const detail = new GroundDetail(async () => null);
    detail.shown(REGION, false);
    await Promise.resolve();
    expect(detail.shown(REGION, false)).toEqual([]);
  });
});
