import { describe, expect, it } from "vitest";
import { LoadProgress } from "./load-progress";

const pending = new Promise<never>(() => {});

describe("LoadProgress", () => {
  it("counts bytes once the sizes are known", async () => {
    const progress = new LoadProgress();
    progress.setSizes({ small: 100, big: 300 });
    void progress.track("big", pending);
    await progress.track("small", Promise.resolve());
    expect(progress.current()).toEqual({ share: 0.25, bytes: { loaded: 100, total: 400 } });
  });

  it("counts files without sizes", async () => {
    const progress = new LoadProgress();
    void progress.track("big", pending);
    await progress.track("small", Promise.resolve());
    expect(progress.current()).toEqual({ share: 0.5, bytes: null });
  });

  it("starts at zero", () => {
    expect(new LoadProgress().current().share).toBe(0);
  });
});
