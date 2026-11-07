import type { ScriptLibrary } from "../scripts/script-library";
import { formatParam, ParamStore, parseParam } from "../scripts/team-params";
import { fittingScripts, PickStore, seatScripts, type Picks } from "../scripts/team-picks";
import type { Preset, SeatScript } from "../sim/scripting/preset";
import {
  scriptOf,
  type DefenderScriptInfo,
  type Param,
  type ParamValues,
  type ScriptInfo,
  type TeammateScriptInfo,
} from "../sim/scripting/script-info";
import type { Team, Teammate } from "../sim/scripting/scripted-game";
import { SEAT_ROLES, seatLabel, seatsOf, type ScrollOrder, type Seat, type TeammateSeat } from "../sim/scroll-order";
import standInAttacker from "../strategies/stand-in-attacker";
import type { Tile } from "../sim/tile";
import { required } from "./dom";
import { IDLE, scriptOptions } from "./script-options";

/** What the team picks depend on, from the wave settings. */
export interface TeamContext {
  wave(): number;
  order(): ScrollOrder;
  preset(): Preset | null;
  /** Picks the wave, as if in its picker. */
  setWave(wave: number): void;
}

/**
 * The script picker for each seat of the scroll order, which a preset fills in. A seat lists the scripts for its role,
 * the wave's first, and plays idle without one. Picking a script for another wave picks its wave. Picks are saved by
 * seat, and apply on restart.
 */
export class TeamSelect {
  private readonly rows: HTMLElement;
  private readonly store: PickStore;
  private readonly params: ParamStore;
  private picks: Picks = {};

  constructor(
    root: HTMLElement,
    private readonly library: ScriptLibrary,
    private readonly context: TeamContext,
    storage: Storage | null,
  ) {
    this.rows = required(root, "[data-team=seats]");
    this.store = new PickStore(storage);
    this.params = new ParamStore(storage);
  }

  /** Restores the saved picks, or fills them from the preset if none are saved. */
  restore(): void {
    const saved = this.store.load();
    if (saved === null) {
      this.fill(this.context.preset());
    } else {
      this.picks = saved;
      this.show();
    }
  }

  /** Fills each seat with the preset's script, or sets every seat to idle without a preset. */
  fill(preset: Preset | null): void {
    this.params.clear();
    if (preset === null) {
      this.picks = {};
      this.store.save(this.picks);
    } else {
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
    this.rows.replaceChildren(...seatsOf(order).flatMap((seat) => [this.row(order, seat), ...this.paramFields(seat)]));
  }

  /** Picks the script with the id for the seat, or idle for an empty id. */
  choose(seat: Seat, id: string): void {
    this.pick({ [seat]: id });
    this.show();
  }

  /** Returns the id of the seat's picked script, or null when it plays idle. */
  pickedId(seat: Seat): string | null {
    return this.pickedScript(seat)?.id ?? null;
  }

  /** Returns the team the picks make, with typed parameters over a preset's where a seat keeps its script. */
  team(): Team {
    const scrollOrder = this.context.order();
    const scriptFor = (seat: Seat) => {
      const info = this.pickedScript(seat);
      return info === null ? null : { info, params: this.paramsOf(seat, info) };
    };
    const defender = scriptFor("defender");
    const teammates = seatsOf(scrollOrder).flatMap((seat): Teammate[] => {
      const picked = seat === "defender" ? null : scriptFor(seat);
      const script = picked === null ? null : scriptOf(picked.info as TeammateScriptInfo, picked.params);
      return script === null ? [] : [{ seat: seat as TeammateSeat, script }];
    });
    const attacking = teammates.some(({ seat }) => SEAT_ROLES[seat] === "attacker");
    // without an attacker, fighters and rangers would keep the wave from ending
    if (!attacking && seatsOf(scrollOrder).includes("2nd attacker")) {
      teammates.push({ seat: "2nd attacker", script: scriptOf(standInAttacker) });
    }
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
    name.textContent = seatLabel(order, seat);
    const select = document.createElement("select");
    const scripts = seatScripts(this.library.all(), seat);
    select.append(...scriptOptions(scripts, this.context.wave()));
    select.value = this.pickedScript(seat)?.id ?? IDLE;
    select.addEventListener("change", () => {
      this.pick({ [seat]: select.value });
      const info = scripts.find((script) => script.id === select.value);
      if (info !== undefined && !info.waves.includes(this.context.wave())) {
        this.context.setWave(info.waves[0]!);
      }
      this.show();
    });
    label.append(name, select);
    return label;
  }

  // a field for each parameter of the seat's script, which apply on restart like the picks
  private paramFields(seat: Seat): HTMLElement[] {
    const info = this.pickedScript(seat);
    if (info === null) {
      return [];
    }
    const values = this.paramsOf(seat, info);
    return Object.entries(info.params ?? {}).map(([name, param]) =>
      paramField(param, formatParam(values[name] ?? param.default), (value) => {
        this.params.set(seat, info, name, value);
      }),
    );
  }

  private paramsOf(seat: Seat, info: ScriptInfo): Partial<ParamValues> {
    const preset = this.context.preset();
    const fromPreset = preset === null ? undefined : presetSeat(preset, seat);
    return { ...(fromPreset?.script.id === info.id ? fromPreset.params : {}), ...this.params.load(seat, info) };
  }

  private pickedScript(seat: Seat): ScriptInfo | null {
    const id = this.picks[seat];
    return this.fitting(seat).find((info) => info.id === id) ?? null;
  }

  private fitting(seat: Seat): ScriptInfo[] {
    return fittingScripts(this.library.all(), seat, this.context.wave());
  }

  private pick(picks: Picks): void {
    this.picks = { ...this.picks, ...picks };
    this.store.save(this.picks);
  }
}

// a blank field goes back to the script's value, and text that doesn't parse is flagged and ignored
function paramField(param: Param, shown: string, onValue: (value: number | Tile | null) => void): HTMLElement {
  const field = document.createElement("label");
  field.className = "panel__row";
  const name = document.createElement("span");
  name.className = "panel__label";
  // script text comes from script authors, so it only ever goes in as text
  name.textContent = param.label;
  const input = document.createElement("input");
  input.type = "text";
  input.spellcheck = false;
  input.value = shown;
  input.addEventListener("input", () => {
    const value = parseParam(param, input.value);
    input.classList.toggle("panel__input--invalid", value === null && input.value.trim() !== "");
    if (value !== null || input.value.trim() === "") {
      onValue(value);
    }
  });
  field.append(name, input);
  return field;
}

function presetSeat(preset: Preset, seat: Seat): SeatScript<ScriptInfo> | undefined {
  return seat === "defender" ? preset.defender : preset.teammates?.[seat];
}
