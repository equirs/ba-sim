import { describe, expect, it, vi } from "vitest";
import type { GameView } from "./view";
import { ViewSwitch } from "./view-switch";

const fakeView = () => ({ setShown: vi.fn() }) as unknown as GameView;

describe("ViewSwitch", () => {
  it("reports loading until the 3D view shows", async () => {
    const threeD = fakeView();
    const views = new ViewSwitch(fakeView(), () => Promise.resolve(threeD));
    const shown = views.showThreeD(true);
    expect(views.loadingThreeD).toBe(true);
    await shown;
    expect(views.loadingThreeD).toBe(false);
    expect(views.active).toBe(threeD);
  });

  it("stops reporting loading when the 2D view is picked again", async () => {
    const flat = fakeView();
    const views = new ViewSwitch(flat, () => Promise.resolve(fakeView()));
    const first = views.showThreeD(true);
    const second = views.showThreeD(false);
    expect(views.loadingThreeD).toBe(false);
    await Promise.all([first, second]);
    expect(views.active).toBe(flat);
  });

  it("stops reporting loading when the 3D view fails", async () => {
    const views = new ViewSwitch(fakeView(), () => Promise.reject(new Error("no WebGL")));
    await expect(views.showThreeD(true)).rejects.toThrow("no WebGL");
    expect(views.loadingThreeD).toBe(false);
  });
});
