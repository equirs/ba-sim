import { describe, expect, it } from "vitest";
import { waveSeconds } from "../../sim/wave/schedule";
import { presetWave } from "../../scripting/preset";
import { play } from "../../scripting/run/sweep";
import { preset } from "../catalog";

describe("Blue wave 9", () => {
  const options = { ...presetWave(preset("Blue")), depth: 1, attackersPotted: true };
  const end = (movements: string) => waveSeconds(play(options, movements.split(" ")).allDeadTick!);

  it("kills every runner by 73.8 when they all go south", () => {
    expect(end("s s s s s s s s s")).toBeCloseTo(73.8);
  });

  it.each(["s s e s e e e s s", "s w s e e s s s s", "e e s s s s s s s"])(
    "kills every runner by 73.8 with any runner 2 opener (%s)",
    (movements) => {
      expect(end(movements)).toBeCloseTo(73.8);
    },
  );
});
