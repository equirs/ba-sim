import type { ScriptInfo } from "../sim/scripting/script-info";
import { SEAT_ROLES, type Seat } from "../sim/scroll-order";

const STORAGE_KEY = "ba-sim.team";

/** The id of the script picked for each seat. Seats without one play idle. */
export type Picks = Partial<Record<Seat, string>>;

/** The picks, saved in this browser. */
export class PickStore {
  constructor(private readonly storage: Storage | null) {}

  /** Returns the saved picks, or null if none are saved. */
  load(): Picks | null {
    try {
      const saved: unknown = JSON.parse(this.storage?.getItem(STORAGE_KEY) ?? "null");
      return typeof saved === "object" && saved !== null && !Array.isArray(saved) ? (saved as Picks) : null;
    } catch {
      return null;
    }
  }

  save(picks: Picks): void {
    try {
      this.storage?.setItem(STORAGE_KEY, JSON.stringify(picks));
    } catch {
      // the picks still apply until the page closes
    }
  }
}

/** Returns the scripts that fit the seat on the wave, in the order given. */
export function fittingScripts(scripts: readonly ScriptInfo[], seat: Seat, wave: number): ScriptInfo[] {
  return scripts.filter((info) => info.waves.includes(wave) && fitsSeat(info, seat));
}

// the leech only idles, so any teammate script fits
function fitsSeat(info: ScriptInfo, seat: Seat): boolean {
  if (seat === "defender" || info.role === "defender") {
    return seat === "defender" && info.role === "defender";
  }
  return seat === "leech" || info.role === SEAT_ROLES[seat];
}
