import type { ScriptLibrary } from "../scripts/script-library";
import type { Preset, SeatScript } from "../sim/scripting/preset";
import {
  scriptOf,
  type DefenderScriptInfo,
  type ScriptInfo,
  type TeammateScriptInfo,
} from "../sim/scripting/script-info";
import type { Team, Teammate } from "../sim/scripting/scripted-game";
import { SEAT_ROLES, seatName, seatsOf, type ScrollOrder, type Seat, type TeammateSeat } from "../sim/scroll-order";
import { required } from "./dom";

const STORAGE_KEY = "ba-sim.team";
const IDLE = "";

/** What the team picks depend on, from the wave settings. */
export interface TeamContext {
  wave(): number;
  order(): ScrollOrder;
  preset(): Preset | null;
}

type Picks = Partial<Record<Seat, string>>;

/**
 * The script picker for each seat of the scroll order, which a preset fills in. A seat lists the scripts for its role
 * and the wave, and plays idle without one. Picks are saved by seat, and apply on restart.
 */
export class TeamSelect {
  private readonly rows: HTMLElement;
  private picks: Picks = {};

  constructor(
    root: HTMLElement,
    private readonly library: ScriptLibrary,
    private readonly context: TeamContext,
    private readonly storage: Storage | null,
  ) {
    this.rows = required(root, "[data-team]");
  }

  /** Restores the saved picks, or fills them from the preset if none are saved. */
  restore(): void {
    const saved = loadPicks(this.storage);
    if (saved === null) {
      this.fill(this.context.preset());
    } else {
      this.picks = saved;
      this.show();
    }
  }

  /** Fills each seat with the preset's script, keeping the picks when no preset is picked. */
  fill(preset: Preset | null): void {
    if (preset !== null) {
      this.pick(
        Object.fromEntries(
          seatsOf(preset.scrollOrder).map((seat) => [seat, presetSeat(preset, seat)?.script.id ?? IDLE]),
        ),
      );
    }
    this.show();
  }

  /** Lists the seats of the scroll order with the scripts that fit each. */
  show(): void {
    const order = this.context.order();
    this.rows.replaceChildren(...seatsOf(order).map((seat) => this.row(order, seat)));
  }

  /** Returns the team the picks make, with a preset's parameters where a seat keeps its script. */
  team(): Team {
    const scrollOrder = this.context.order();
    const preset = this.context.preset();
    const scriptFor = (seat: Seat) => {
      const info = this.pickedScript(seat);
      const presetScript = preset === null ? undefined : presetSeat(preset, seat);
      return info === null ? null : { info, params: presetScript?.script === info ? presetScript.params : undefined };
    };
    const defender = scriptFor("defender");
    const teammates = seatsOf(scrollOrder).flatMap((seat): Teammate[] => {
      const picked = seat === "defender" ? null : scriptFor(seat);
      const script = picked === null ? null : scriptOf(picked.info as TeammateScriptInfo, picked.params);
      return script === null ? [] : [{ seat: seat as TeammateSeat, script }];
    });
    return {
      scrollOrder,
      ...(defender === null ? {} : { script: scriptOf(defender.info as DefenderScriptInfo, defender.params) }),
      teammates,
    };
  }

  private row(order: ScrollOrder, seat: Seat): HTMLElement {
    const label = document.createElement("label");
    label.className = "panel__row";
    const name = document.createElement("span");
    name.className = "panel__label";
    name.textContent = capitalize(seatName(order, seat));
    const select = document.createElement("select");
    const fitting = this.fitting(seat);
    const yours = new Set(this.library.user.map((script) => script.info));
    select.append(
      option(IDLE, "Idle"),
      group(
        "Built-in",
        fitting.filter((info) => !yours.has(info)),
      ),
      group(
        "Yours",
        fitting.filter((info) => yours.has(info)),
      ),
    );
    select.value = this.pickedScript(seat)?.id ?? IDLE;
    select.addEventListener("change", () => this.pick({ [seat]: select.value }));
    label.append(name, select);
    return label;
  }

  private pickedScript(seat: Seat): ScriptInfo | null {
    const id = this.picks[seat];
    return this.fitting(seat).find((info) => info.id === id) ?? null;
  }

  private fitting(seat: Seat): ScriptInfo[] {
    const wave = this.context.wave();
    return this.library.all().filter((info) => info.waves.includes(wave) && fitsSeat(info, seat));
  }

  private pick(picks: Picks): void {
    this.picks = { ...this.picks, ...picks };
    try {
      this.storage?.setItem(STORAGE_KEY, JSON.stringify(this.picks));
    } catch {
      // the picks still apply until the page closes
    }
  }
}

// the leech only idles, so any teammate script fits
function fitsSeat(info: ScriptInfo, seat: Seat): boolean {
  if (seat === "defender" || info.role === "defender") {
    return seat === "defender" && info.role === "defender";
  }
  return seat === "leech" || info.role === SEAT_ROLES[seat];
}

function presetSeat(preset: Preset, seat: Seat): SeatScript<ScriptInfo> | undefined {
  return seat === "defender" ? preset.defender : preset.teammates?.[seat];
}

function loadPicks(storage: Storage | null): Picks | null {
  try {
    const saved: unknown = JSON.parse(storage?.getItem(STORAGE_KEY) ?? "null");
    return typeof saved === "object" && saved !== null && !Array.isArray(saved) ? (saved as Picks) : null;
  } catch {
    return null;
  }
}

function group(label: string, scripts: readonly ScriptInfo[]): HTMLOptGroupElement {
  const element = document.createElement("optgroup");
  element.label = label;
  element.hidden = scripts.length === 0;
  // script names come from script authors, so they only ever go in as text
  element.append(...scripts.map((info) => option(info.id, info.name)));
  return element;
}

function option(value: string, text: string): HTMLOptionElement {
  const element = document.createElement("option");
  element.value = value;
  element.textContent = text;
  return element;
}

function capitalize(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}
