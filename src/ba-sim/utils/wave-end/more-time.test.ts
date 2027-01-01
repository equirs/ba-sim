import { describe, expect, it } from "vitest";
import { playFixed, type FixedWave } from "../../../scripting/run/play-fixed";
import { waveTick } from "../../../sim/wave/schedule";
import { preset } from "../../../strategies/catalog";

// plays a W9 Standard wave, with the ticks the main caped for the healer player's "x"
function playStandard(fixed: FixedWave) {
  const { notes, waveEndTick } = playFixed(preset("Standard", 9), fixed);
  const capes = notes.filter(({ label }) => label === "ranging-cape for the healer's food");
  return { capedOn: capes.map(({ tick }) => tick), waveEndTick };
}

describe("the healer's x call", () => {
  it("has the main cape over the call change when the healers need more of the called food", () => {
    const { capedOn, waveEndTick } = playStandard({ runners: "w", healers: { 7: "h (98,54) 68.4(36,88)" } });
    expect(capedOn).toEqual([waveTick(88.8)]);
    expect(waveEndTick).toBe(waveTick(96.0));
  });

  it("isn't made when the healers die by 90.0 without more food", () => {
    const { capedOn, waveEndTick } = playStandard({ healers: { 7: "h (98,54)" } });
    expect(capedOn).toEqual([]);
    expect(waveEndTick).toBe(waveTick(90.0));
  });
});
