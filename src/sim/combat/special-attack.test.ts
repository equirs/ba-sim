import { describe, expect, it } from "vitest";
import { SpecialAttack } from "./special-attack";

function regenerateThrough(spec: SpecialAttack, from: number, to: number): void {
  for (let tick = from; tick <= to; tick++) {
    spec.regenerate(tick);
  }
}

describe("spec energy", () => {
  it("comes back 50 ticks after it drops from full, then every 50, however many specs follow", () => {
    const spec = new SpecialAttack();
    spec.armed = true;
    spec.use(50, 57);
    spec.armed = true;
    spec.use(50, 61);
    regenerateThrough(spec, 58, 106);
    expect(spec.energy).toBe(0);
    spec.regenerate(107);
    expect(spec.energy).toBe(10);
    regenerateThrough(spec, 108, 157);
    expect(spec.energy).toBe(20);
  });

  it("counts from the next drop once full again", () => {
    const spec = new SpecialAttack();
    spec.energy = 90;
    regenerateThrough(spec, 1, 51);
    expect(spec.energy).toBe(100);
    spec.armed = true;
    spec.use(50, 70);
    regenerateThrough(spec, 52, 119);
    expect(spec.energy).toBe(50);
    spec.regenerate(120);
    expect(spec.energy).toBe(60);
  });
});
