import { fetchClientFile, HAS_CLIENT_FILES } from "../assets/client-files";

/**
 * Plays the client's sound effects, rendered from the cache to WAV files by the dev-only SynthExport. Browsers start
 * audio only after a user gesture, so the first click or key press unlocks it.
 */
export class SoundEffects {
  private context: AudioContext | null = null;
  private readonly buffers = new Map<number, Promise<AudioBuffer | null>>();

  constructor(private readonly ids: readonly number[]) {
    const unlock = () => {
      this.start();
      window.removeEventListener("pointerdown", unlock);
      window.removeEventListener("keydown", unlock);
    };
    window.addEventListener("pointerdown", unlock);
    window.addEventListener("keydown", unlock);
  }

  /** Plays the sound at a volume out of the max, if it loaded. */
  play(id: number, volume: number, maxVolume: number): void {
    const context = this.context;
    if (context === null) {
      return;
    }
    void this.buffers.get(id)?.then((buffer) => {
      if (buffer === null) {
        return;
      }
      const gain = context.createGain();
      gain.gain.value = volume / maxVolume;
      const source = context.createBufferSource();
      source.buffer = buffer;
      source.connect(gain).connect(context.destination);
      source.start();
    });
  }

  private start(): void {
    if (this.context !== null || !HAS_CLIENT_FILES) {
      return;
    }
    const context = new AudioContext();
    this.context = context;
    for (const id of this.ids) {
      this.buffers.set(id, load(context, id));
    }
  }
}

async function load(context: AudioContext, id: number): Promise<AudioBuffer | null> {
  try {
    const file = await fetchClientFile(`cache-sounds/sound-${id}.wav`);
    return file !== null ? await context.decodeAudioData(await file.arrayBuffer()) : null;
  } catch {
    return null;
  }
}
