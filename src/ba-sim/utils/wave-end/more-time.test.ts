import { describe, expect, it } from "vitest";
import { play } from "../../../scripting/run/sweep";
import { presetWave } from "../../../scripting/preset";
import { preset } from "../../../strategies/catalog";
import { waveTick } from "../../../sim/wave/schedule";

const CAPED = "ranging-cape for the healer's food";
const run = (seed: number) => play({ ...presetWave(preset("Standard", 9)), depth: 1, attackersPotted: true, seed }, []);

describe("the healer's x call", () => {
  it("has the main cape over the call change when the healers need more of the called food", () => {
    const caped = run(112).notes.find(({ label }) => label === CAPED);
    expect(caped).toBeDefined();
    expect(caped!.tick).toBeGreaterThan(waveTick(87.0));
  });

  it("isn't made in a wave that ends by 90.0", () => {
    const wave = run(1);
    expect(wave.waveEndTick).toBeLessThanOrEqual(waveTick(90.0));
    expect(wave.notes.map(({ label }) => label)).not.toContain(CAPED);
  });
});
