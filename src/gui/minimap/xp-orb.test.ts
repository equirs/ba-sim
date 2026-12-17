import { describe, expect, it } from "vitest";
import { MemoryStorage } from "../../markers/memory-storage";
import { showsXpOrb, type OrbHiding } from "./minimap-orbs";
import { XpDrops, xpOrbCovers, xpOrbOptions } from "./xp-orb";

const HIDE_ALL: OrbHiding = {
  hideOrbs: "non-attacker",
  hideHitpointsOrb: true,
  hidePrayerOrb: true,
  hideRunOrb: true,
  hideSpecOrb: true,
  hideXpOrb: true,
};
const VIEW = { width: 765, height: 503 };

describe("XP orb", () => {
  it("shows the drops on Show and hides them on Hide, across page loads", () => {
    const storage = new MemoryStorage();
    const drops = new XpDrops(storage);
    expect(drops.shown).toBe(false);
    const [show, setup] = xpOrbOptions(drops);
    expect([show!.action, setup!.action]).toEqual(["Show", "Setup"]);
    show!.act!();
    expect(new XpDrops(storage).shown).toBe(true);
    expect(xpOrbOptions(drops)[0]!.action).toBe("Hide");
  });

  it("sits above the hitpoints orb, 17 down in the orbs' interface", () => {
    expect(xpOrbCovers(VIEW, { x: 765 - 211, y: 10 + 17 })).toBe(true);
    expect(xpOrbCovers(VIEW, { x: 765 - 211 + 27, y: 10 + 17 })).toBe(false);
  });

  it("hides with the other orbs Orb Hider hides, unless unchecked", () => {
    expect(showsXpOrb(HIDE_ALL, "healer")).toBe(false);
    expect(showsXpOrb(HIDE_ALL, "attacker")).toBe(true);
    expect(showsXpOrb({ ...HIDE_ALL, hideXpOrb: false }, "healer")).toBe(true);
  });
});
