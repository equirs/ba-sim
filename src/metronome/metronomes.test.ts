import { describe, expect, it } from "vitest";
import { DEFAULT_METRONOMES, Metronomes, TICK_SOUND, TOCK_SOUND, type MetronomeOptions } from "./metronomes";

const ON: MetronomeOptions = { ...DEFAULT_METRONOMES, enabled: true, sound: true };

// a wave that plays, sending its sounds to the callback
const playing = (play: (sound: number) => void) => ({ playing: true, play });

// plays ticks 1 to `last` in order and returns the sounds by tick
function soundsOver(metronomes: Metronomes, options: MetronomeOptions, last: number): [number, number][] {
  const played: [number, number][] = [];
  for (let tick = 0; tick <= last; tick++) {
    metronomes.update(
      tick,
      options,
      playing((sound) => played.push([tick, sound])),
    );
  }
  return played;
}

describe("metronomes", () => {
  it("ticks on every tick count'th tick and alternates in the tock when it has a volume", () => {
    const options = { ...ON, tickCount: 2, tockVolume: 64 };
    expect(soundsOver(new Metronomes(), options, 8)).toEqual([
      [2, TICK_SOUND],
      [4, TOCK_SOUND],
      [6, TICK_SOUND],
      [8, TOCK_SOUND],
    ]);
  });

  it("plays the tick in the tock's turn when the tock's volume is 0", () => {
    expect(soundsOver(new Metronomes(), ON, 3)).toEqual([
      [1, TICK_SOUND],
      [2, TICK_SOUND],
      [3, TICK_SOUND],
    ]);
  });

  it("cycles the box through its colors, changing every tick count'th tick", () => {
    const metronomes = new Metronomes();
    const options = { ...ON, visual: { ...ON.visual, tickCount: 2, colors: ["#111111", "#222222", "#333333"] } };
    const colors = [];
    for (let tick = 0; tick <= 7; tick++) {
      metronomes.update(
        tick,
        options,
        playing(() => {}),
      );
      colors.push(metronomes.view(options)!.color);
    }
    expect(colors).toEqual(["#ffffff", "#111111", "#111111", "#222222", "#222222", "#333333", "#333333", "#111111"]);
  });

  it("shows the color count with a tick count of 1, else the tick count", () => {
    const metronomes = new Metronomes();
    const shown = { ...ON, visual: { ...ON.visual, showTick: true } };
    soundsOver(metronomes, shown, 3);
    expect(metronomes.view(shown)!.number?.text).toBe("1");
    const counting = { ...shown, visual: { ...shown.visual, tickCount: 3 } };
    const other = new Metronomes();
    soundsOver(other, counting, 2);
    expect(other.view(counting)!.number?.text).toBe("2");
  });

  it("doesn't tick on a rewind or a seek", () => {
    const metronomes = new Metronomes();
    const played: number[] = [];
    for (const tick of [0, 1, 0, 40, 41]) {
      metronomes.update(
        tick,
        ON,
        playing(() => played.push(tick)),
      );
    }
    expect(played).toEqual([1, 41]);
  });

  it("starts over when turned off", () => {
    const metronomes = new Metronomes();
    const options = { ...ON, tickCount: 2, tickVolume: 64, tockVolume: 64 };
    soundsOver(metronomes, options, 3);
    metronomes.update(
      4,
      { ...options, enabled: false },
      playing(() => {}),
    );
    expect(metronomes.view({ ...options, enabled: false })).toBeNull();
    const played: number[] = [];
    const sounds: number[] = [];
    for (const tick of [10, 11, 12]) {
      metronomes.update(
        tick,
        options,
        playing((sound) => {
          played.push(tick);
          sounds.push(sound);
        }),
      );
    }
    // counting from 10 again, the first sound is a tick
    expect(played).toEqual([12]);
    expect(sounds).toEqual([TICK_SOUND]);
  });

  it("stays silent while paused, plays only the latest of several ticks, and plays nothing with the sound off", () => {
    const metronomes = new Metronomes();
    const played: number[] = [];
    const play = (tick: number) => () => played.push(tick);
    metronomes.update(0, ON, { playing: false, play: play(0) });
    metronomes.update(1, ON, { playing: false, play: play(1) });
    metronomes.update(4, ON, { playing: true, play: play(4) });
    metronomes.update(5, { ...ON, sound: false }, { playing: true, play: play(5) });
    expect(played).toEqual([4]);
  });
});
