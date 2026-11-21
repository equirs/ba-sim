import type { Param, ParamValues, ScriptInfo, SecondsParam, TileParam } from "../sim/scripting/script-info";
import type { Seat } from "../sim/scroll-order";
import { tile, type Tile } from "../sim/tile";

const STORAGE_KEY = "ba-sim.team-params";

type ParamValue = number | Tile | boolean;

// values typed for a seat, kept with the script they belong to so they don't carry over to another
interface SeatParams {
  readonly id: string;
  readonly values: Readonly<Record<string, ParamValue>>;
}

/** The parameter values typed for each seat's script, saved in this browser. */
export class ParamStore {
  constructor(private readonly storage: Storage | null) {}

  /** Returns the values typed for the seat's script that still fit the script's parameters. */
  load(seat: Seat, info: ScriptInfo): Partial<ParamValues> {
    const saved = this.all()[seat];
    if (saved?.id !== info.id) {
      return {};
    }
    const fitting = Object.entries(saved.values).filter(([name, value]) => fits(info.params?.[name], value));
    return Object.fromEntries(fitting);
  }

  /** Saves a value for the seat's script, or forgets it when null. */
  set(seat: Seat, info: ScriptInfo, name: string, value: ParamValue | null): void {
    const all = this.all();
    const kept = all[seat]?.id === info.id ? { ...all[seat].values } : {};
    delete kept[name];
    const values = value === null ? kept : { ...kept, [name]: value };
    this.write({ ...all, [seat]: { id: info.id, values } });
  }

  /** Forgets every seat's values, as a preset's pick does. */
  clear(): void {
    this.write({});
  }

  private all(): Partial<Record<Seat, SeatParams>> {
    try {
      const saved: unknown = JSON.parse(this.storage?.getItem(STORAGE_KEY) ?? "{}");
      return typeof saved === "object" && saved !== null && !Array.isArray(saved) ? saved : {};
    } catch {
      return {};
    }
  }

  private write(all: Partial<Record<Seat, SeatParams>>): void {
    try {
      this.storage?.setItem(STORAGE_KEY, JSON.stringify(all));
    } catch {
      // the values still apply until the page closes
    }
  }
}

function fits(param: Param | undefined, value: unknown): boolean {
  if (param?.kind === "toggle") {
    return typeof value === "boolean";
  }
  if (param?.kind === "seconds") {
    return typeof value === "number" && Number.isFinite(value) && value >= 0;
  }
  const { x, y } = (value ?? {}) as Partial<Tile>;
  return param?.kind === "tile" && Number.isInteger(x) && Number.isInteger(y);
}

/** Parses a parameter typed as text, or returns null if it isn't valid. */
export function parseParam(param: SecondsParam | TileParam, text: string): number | Tile | null {
  if (param.kind === "seconds") {
    const seconds = Number(text.trim());
    return text.trim() !== "" && Number.isFinite(seconds) && seconds >= 0 ? seconds : null;
  }
  const match = /^\s*\(?\s*(\d+)\s*,\s*(\d+)\s*\)?\s*$/.exec(text);
  return match === null ? null : tile(Number(match[1]), Number(match[2]));
}

/** Writes a value the way {@link parseParam} reads it. */
export function formatParam(value: number | Tile): string {
  return typeof value === "number" ? value.toFixed(1) : `${value.x}, ${value.y}`;
}
