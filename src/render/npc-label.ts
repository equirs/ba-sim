import { waveSeconds } from "../sim/wave/schedule";
import type { NpcLabel } from "./view";

/**
 * Returns a healer's, fighter's or ranger's label, e.g. "3" for its spawn order or "54s" for its spawn time, or null for
 * no label.
 */
export function npcLabel(npc: { readonly id: number; readonly spawnedOn: number }, label: NpcLabel): string | null {
  switch (label) {
    case "none":
      return null;
    case "index":
      return String(npc.id);
    case "spawn":
      return `${secondsText(npc.spawnedOn)}s`;
  }
}

// whole seconds without a decimal, e.g. "6" or "6.6"
function secondsText(tick: number): string {
  const tenths = Math.round(waveSeconds(tick) * 10);
  return tenths % 10 === 0 ? String(tenths / 10) : (tenths / 10).toFixed(1);
}
