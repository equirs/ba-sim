/** The client's sound effects the Metronome plays: GE_UP_AMOUNT for a tick and GE_DOWN_AMOUNT for a tock. */
export const TICK_SOUND = 3929;
export const TOCK_SOUND = 3930;
/** The highest sound effect volume, as RuneLite's SoundEffectVolume has it. */
export const MAX_VOLUME = 127;

/** The settings of the Metronome and Visual Metronome plugins, which the Metronomes entry bundles. */
export interface MetronomeOptions {
  readonly enabled: boolean;
  /** Whether the audio metronome plays. */
  readonly sound: boolean;
  /** The tick on which a sound plays, or 0 for none. */
  readonly tickCount: number;
  /** The tick and tock volumes out of {@link MAX_VOLUME}. 0 leaves a sound out. */
  readonly tickVolume: number;
  readonly tockVolume: number;
  readonly visual: VisualMetronomeOptions;
}

export interface VisualMetronomeOptions {
  readonly enabled: boolean;
  /** The tick on which the color changes. */
  readonly tickCount: number;
  /** The box's width and height in pixels. */
  readonly boxSize: number;
  readonly showTick: boolean;
  readonly numberColor: string;
  /** The colors cycled through, from the tick color on. */
  readonly colors: readonly string[];
}

/** The plugins' defaults, with Metronomes off as RuneLite's Metronome is. */
export const DEFAULT_METRONOMES: MetronomeOptions = {
  enabled: false,
  sound: false,
  tickCount: 1,
  tickVolume: 96,
  tockVolume: 0,
  visual: {
    enabled: true,
    tickCount: 1,
    boxSize: 25,
    showTick: false,
    numberColor: "#00ffff",
    colors: ["#ffffff", "#808080"],
  },
};

/** What the visual metronome's box shows. */
export interface VisualMetronomeView {
  readonly color: string;
  readonly size: number;
  /** The tick number and its color, if shown. */
  readonly number: { readonly text: string; readonly color: string } | null;
}

// the plugin's box is white until its first tick
const START_COLOR = "#ffffff";
// how many ticks a frame may have missed before a jump counts as a seek, which doesn't tick the metronomes
const MAX_CATCH_UP = 5;

/** Runs both metronomes' counters, which count game ticks from when the plugin turned on, as the plugins do. */
export class Metronomes {
  private soundTicks = 0;
  private shouldTock = false;
  private visualTicks = 0;
  private colorIndex = 0;
  private color = START_COLOR;
  private lastTick: number | null = null;

  /**
   * Counts the game ticks since the last call. A rewind or a seek resyncs without ticking, and turning the plugin off
   * resets the counters. Sounds only play while the wave plays, and only for the latest tick, so stepping while paused
   * or scrubbing is silent.
   */
  update(
    tick: number,
    options: MetronomeOptions,
    { playing, play }: { readonly playing: boolean; readonly play: (sound: number, volume: number) => void },
  ): void {
    if (!options.enabled) {
      this.reset();
      return;
    }
    const passed = this.lastTick === null ? 0 : tick - this.lastTick;
    this.lastTick = tick;
    if (passed <= 0 || passed > MAX_CATCH_UP) {
      return;
    }
    for (let i = 0; i < passed; i++) {
      const audible = options.sound && playing && i === passed - 1;
      this.tickSound(options, audible ? play : () => {});
      this.tickVisual(options.visual);
    }
  }

  /** Returns the visual metronome's box, or null while it is off. */
  view({ enabled, visual }: MetronomeOptions): VisualMetronomeView | null {
    if (!enabled || !visual.enabled) {
      return null;
    }
    // with a tick count of 1 the box counts colors, else ticks
    const count = visual.tickCount === 1 ? this.colorIndex : this.visualTicks;
    const number = visual.showTick ? { text: String(count), color: visual.numberColor } : null;
    return { color: this.color, size: visual.boxSize, number };
  }

  private tickSound(
    { tickCount, tickVolume, tockVolume }: MetronomeOptions,
    play: (sound: number, volume: number) => void,
  ) {
    if (tickCount === 0 || ++this.soundTicks % tickCount !== 0) {
      return;
    }
    if (this.shouldTock && tockVolume > 0) {
      play(TOCK_SOUND, tockVolume);
    } else if (tickVolume > 0) {
      play(TICK_SOUND, tickVolume);
    }
    this.shouldTock = !this.shouldTock;
  }

  private tickVisual({ tickCount, colors }: VisualMetronomeOptions): void {
    // a lowered tick count starts the count over, as the plugin does on a config change
    if (this.visualTicks > tickCount) {
      this.visualTicks = 0;
    }
    if (this.visualTicks % tickCount === 0) {
      this.visualTicks = 0;
      if (this.colorIndex >= colors.length) {
        this.colorIndex = 0;
      }
      this.color = colors[this.colorIndex++] ?? START_COLOR;
    }
    this.visualTicks++;
  }

  private reset(): void {
    this.soundTicks = 0;
    this.shouldTock = false;
    this.visualTicks = 0;
    this.colorIndex = 0;
    this.color = START_COLOR;
    this.lastTick = null;
  }
}
