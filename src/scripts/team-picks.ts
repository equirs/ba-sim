import type { ScriptInfo } from "../sim/scripting/script-info";
import { SEAT_ROLES, type ScrollOrder, type Seat } from "../sim/player/scroll-order";
import { playsFormat } from "../sim/scripting/formats";
import { watchKey } from "./storage-events";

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

  /** Calls the listener when another window saves picks. */
  watch(listener: () => void): void {
    watchKey(STORAGE_KEY, listener);
  }

  save(picks: Picks): void {
    try {
      this.storage?.setItem(STORAGE_KEY, JSON.stringify(picks));
    } catch {
      // the picks still apply until the page closes
    }
  }
}

/** Returns the scripts that fit the seat on the wave in the scroll order's format, in the order given. */
export function fittingScripts(
  scripts: readonly ScriptInfo[],
  seat: Seat,
  wave: number,
  order: ScrollOrder,
): ScriptInfo[] {
  return seatScripts(scripts, seat, order).filter((info) => info.waves.includes(wave));
}

/** Returns the scripts whose role and format fit the scroll order's seat, on any wave. */
export function seatScripts(scripts: readonly ScriptInfo[], seat: Seat, order: ScrollOrder): ScriptInfo[] {
  return scripts.filter((info) => fitsSeat(info, seat) && playsFormat(info, order));
}

// the leech only idles, so any teammate script fits
function fitsSeat(info: ScriptInfo, seat: Seat): boolean {
  if (seat === "defender" || info.role === "defender") {
    return seat === "defender" && info.role === "defender";
  }
  return seat === "leech" || info.role === SEAT_ROLES[seat];
}
