import type { ScriptLibrary } from "../../scripts/script-library";
import { pickCode } from "../../sim/scripting/healer-plan";
import { formatParam, ParamStore, parseParam } from "../../scripts/team-params";
import { fittingScripts, PickStore, seatScripts, type Picks } from "../../scripts/team-picks";
import type { Preset } from "../../sim/scripting/preset";
import {
  type HealerCode,
  type ParamValues,
  type ScriptInfo,
  type SecondsParam,
  type TileParam,
  type ToggleParam,
} from "../../sim/scripting/script-info";
import type { Team } from "../../sim/scripting/scripted-game";
import { teamOf, type TeamSpec } from "../../scripts/team-spec";
import { seatLabel, seatsOf, type ScrollOrder, type Seat } from "../../sim/player/scroll-order";
import standInAttacker from "../../strategies/shared/stand-in-attacker";
import type { Tile } from "../../sim/tile";
import { required } from "../dom";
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
 * seat, and apply on restart. A defender script that uses the jogre bones kit shows the kit's checkbox under it.
 */
export class TeamSelect {
  private readonly rows: HTMLElement;
  private readonly bonesKit: HTMLElement;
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
    this.bonesKit = required(root, "[data-team=bones-kit]");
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

  /** Fills each seat with the preset's script. Without a preset, only a stand-in 2nd attacker plays. */
  fill(preset: Preset | null): void {
    if (preset === null) {
      // without an attacker, fighters and rangers would keep the wave from ending
      this.picks = { "2nd attacker": standInAttacker.id };
      this.store.save(this.picks);
    } else {
      this.pick(
        Object.fromEntries(seatsOf(preset.scrollOrder).map((seat) => [seat, preset.seats[seat]?.script.id ?? IDLE])),
      );
    }
    this.show();
  }

  /** Lists the seats of the scroll order with the scripts that fit each. */
  show(): void {
    const order = this.context.order();
    const defender = this.pickedScript("defender");
    // a hidden checkbox is disabled, so its check doesn't apply
    const offersKit = defender?.role === "defender" && defender.bonesKit === true;
    this.bonesKit.hidden = !offersKit;
    required<HTMLInputElement>(this.bonesKit, "input").disabled = !offersKit;
    const kit = (seat: Seat) => (seat === "defender" ? [this.bonesKit] : []);
    this.rows.replaceChildren(
      ...seatsOf(order).flatMap((seat) => [this.row(order, seat), ...this.paramFields(seat), ...kit(seat)]),
    );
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

  /**
   * Returns the team the picks make, with typed parameters over a preset's where a seat keeps its script. It matches
   * the team a worker loads from {@link spec}, so a takeover's re-run plays the wave the worker did.
   */
  team(): Team {
    const scrollOrder = this.context.order();
    const seats = seatsOf(scrollOrder).flatMap((seat) => {
      const info = this.pickedScript(seat);
      return info === null ? [] : [{ seat, info, params: this.paramsOf(seat, info) }];
    });
    return teamOf(scrollOrder, seats);
  }

  /** Returns the team the picks make as plain data, e.g. for a worker to load. */
  spec(): TeamSpec {
    const scrollOrder = this.context.order();
    const scripts = seatsOf(scrollOrder).flatMap((seat) => {
      const info = this.pickedScript(seat);
      const source = info === null ? null : (this.library.userScript(info)?.source ?? null);
      return info === null ? [] : [[seat, { id: info.id, source, params: this.paramsOf(seat, info) }] as const];
    });
    return { scrollOrder, scripts: Object.fromEntries(scripts) };
  }

  /** Returns the healer code each seat's script plays with its parameters, for the scripts that have one. */
  healerCodes(): Partial<Record<Seat, HealerCode>> {
    const codes = seatsOf(this.context.order()).flatMap((seat) => {
      const info = this.pickedScript(seat);
      const code = info !== null && "codes" in info ? pickCode(info.codes ?? [], this.paramsOf(seat, info)) : null;
      return code === null ? [] : [[seat, code] as const];
    });
    return Object.fromEntries(codes);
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
    return Object.entries(info.params ?? {}).map(([name, param]) => {
      const value = values[name];
      const onValue = (picked: number | Tile | boolean | null) => this.params.set(seat, info, name, picked);
      if (param.kind === "toggle") {
        return toggleField(param, typeof value === "boolean" ? value : param.default, onValue);
      }
      const shown = value === undefined || typeof value === "boolean" ? param.default : value;
      return paramField(param, formatParam(shown), onValue);
    });
  }

  private paramsOf(seat: Seat, info: ScriptInfo): Partial<ParamValues> {
    const preset = this.context.preset();
    const fromPreset = preset?.seats[seat];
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

function toggleField(param: ToggleParam, shown: boolean, onValue: (value: boolean) => void): HTMLElement {
  const field = document.createElement("label");
  field.className = "panel__check";
  const input = document.createElement("input");
  input.type = "checkbox";
  input.checked = shown;
  input.addEventListener("change", () => onValue(input.checked));
  // script text comes from script authors, so it only ever goes in as text
  field.append(input, ` ${param.label}`);
  return field;
}

// a blank field goes back to the script's value, and text that doesn't parse is flagged and ignored
function paramField(
  param: SecondsParam | TileParam,
  shown: string,
  onValue: (value: number | Tile | null) => void,
): HTMLElement {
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
