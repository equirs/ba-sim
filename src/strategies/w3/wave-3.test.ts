import { describe, expect, it } from "vitest";
import type { EggItem } from "../../sim/items/items";
import { waveTick } from "../../sim/wave/schedule";
import { presetWave } from "../../scripting/preset";
import { playFixed } from "../../scripting/run/play-fixed";
import { SOUTH_WEST_OF_TRAP } from "../../ba-sim/tiles";
import { play } from "../../scripting/run/sweep";
import { sameTile, type Tile } from "../../sim/tile";
import { preset } from "../catalog";

describe("a late defender on green in earlies wave 3", () => {
  const collector = ["green-egg"] as const satisfies readonly EggItem[];
  const team = { ...presetWave(preset("Earlies", 3)), attackersPotted: true, forcedCalls: { collector } };
  const options = { ...team, seed: 1, depth: 1, maxTicks: 120 };

  it.each([
    { first: "e", bonesKit: false, calls: ["36.6"] },
    { first: "s", bonesKit: false, calls: [] },
    { first: "e", bonesKit: true, calls: [] },
  ])("types $calls after a first $first runner, with jogre bones $bonesKit", ({ first, bonesKit, calls }) => {
    const typed = new Set<string>();
    play({ ...options, bonesKit }, [first], (game) => {
      const times = game.messages.filter(({ from, text }) => from === game.defender && /^\d/.test(text));
      times.forEach(({ text }) => typed.add(text));
    });
    expect([...typed]).toEqual(calls);
  });
});

describe("eggless wave 3", () => {
  const options = { ...presetWave(preset("Eggless", 3)), depth: 1, maxTicks: 120, attackersPotted: true };

  // bumping the 12s runner as the 12s healer steps away costs 6s
  it("keeps the healer off the 12s runner's way on e e", () => {
    const fixed = { runners: "e e", healers: { 2: "d 2" } };
    const { failures, waveEndTick } = playFixed(preset("Eggless", 3), fixed);
    expect(failures).toEqual([]);
    expect(waveEndTick).toBe(waveTick(44.4));
  });

  // walking on to the catch tile would delay its last 3 foods
  it("feeds the 12s healer on its way to the defender", () => {
    const fixed = { runners: "s e", healers: { 2: "d (8,100) 15.6(56,22)" }, until: 24.0 };
    const fedOn: number[] = [];
    playFixed(preset("Eggless", 3), fixed, (game) => {
      const foods = game.healers.list.find(({ id }) => id === 2)?.foodsEaten ?? 0;
      if (foods > fedOn.length) {
        fedOn.push(game.ticks);
      }
    });
    expect(fedOn).toHaveLength(6);
    expect(fedOn.at(-1)).toBe(waveTick(21.6));
  });

  // held for runners on its catch tile, the healer would feed a 12s healer on the defender late
  it("feeds the 12s healer in its window when it goes to the defender after a south runner", () => {
    let onDefender = false;
    let fedOn = Infinity;
    play({ ...options, seed: 5 }, ["s", "s", "e", "e"], (game) => {
      const twelve = game.healers.list.find(({ id }) => id === 2);
      onDefender ||= twelve?.target?.kind === "player" && twelve.target.player === game.defender;
      if (fedOn === Infinity && (twelve?.foodsEaten ?? 0) > 0) {
        fedOn = game.ticks;
      }
    });
    expect(onDefender).toBe(true);
    expect(fedOn).toBeLessThanOrEqual(waveTick(14.4));
  });

  it("keeps the defender from phasing the healer by the cave on the way back from the logs", () => {
    let healerAt: Tile | null = null;
    const phasedOn: number[] = [];
    play({ ...options, seed: 1 }, ["s", "s", "e", "e"], (game) => {
      const at = healerAt;
      if (
        at !== null &&
        game.ticks > waveTick(17.4) &&
        game.defender.stepsThisTick.some((step) => sameTile(step, at))
      ) {
        phasedOn.push(game.ticks);
      }
      healerAt = game.participants.find(({ role }) => role === "healer")!.player.position;
    });
    expect(phasedOn).toEqual([]);
  });

  // phasing the defender lets the 3rd runner eat before the multikill
  it("keeps the healer from phasing the defender on the south-west food", () => {
    let held = 0;
    let phased = 0;
    const fixed = { runners: "e e e e", healers: { 3: "h 25.8(44,-14)" } };
    const { waveEndTick } = playFixed(preset("Eggless", 3), fixed, ({ defender }) => {
      if (sameTile(defender.position, SOUTH_WEST_OF_TRAP)) {
        held++;
        phased += defender.phased ? 1 : 0;
      }
    });
    expect(held).toBeGreaterThan(0);
    expect(phased).toBe(0);
    expect(waveEndTick).toBe(waveTick(46.8));
  });
});
