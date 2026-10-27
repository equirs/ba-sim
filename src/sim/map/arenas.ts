import { CollisionMap } from "./collision-map";
import wavesOneToNine from "./data/region-7509.json";
import waveTen from "./data/region-7508.json";

// collision dumps from the game, logged by the ba-achievements debug plugin's CollisionLogger
const WAVES_ONE_TO_NINE = new CollisionMap(wavesOneToNine.size, wavesOneToNine.flags);
const WAVE_TEN = new CollisionMap(waveTen.size, waveTen.flags);

export function arenaMap(wave: number): CollisionMap {
  return wave === 10 ? WAVE_TEN : WAVES_ONE_TO_NINE;
}

/** Returns the game region of the wave's arena, which tile coordinates are local to. */
export function arenaRegion(wave: number): number {
  return wave === 10 ? waveTen.region : wavesOneToNine.region;
}
