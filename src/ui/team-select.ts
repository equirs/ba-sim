import type { ScriptLibrary } from "../scripts/script-library";
import { fittingScripts, PickStore, seatScripts, type Picks } from "../scripts/team-picks";
import type { Preset, SeatScript } from "../sim/scripting/preset";
import {
  scriptOf,
  type DefenderScriptInfo,
  type ScriptInfo,
  type TeammateScriptInfo,
} from "../sim/scripting/script-info";
import type { Team, Teammate } from "../sim/scripting/scripted-game";
import { seatLabel, seatsOf, type ScrollOrder, type Seat, type TeammateSeat } from "../sim/scroll-order";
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
  private picks: Picks = {};

  constructor(
    root: HTMLElement,
    private readonly library: ScriptLibrary,
    private readonly context: TeamContext,
    storage: Storage | null,
  ) {
    this.rows = required(root, "[data-team=seats]");
    this.store = new PickStore(storage);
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
    this.rows.replaceChildren(...seatsOf(order).map((seat) => this.row(order, seat)));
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

  /** Returns the team the picks make, with a preset's parameters where a seat keeps its script. */
  team(): Team {
    const scrollOrder = this.context.order();
    const preset = this.context.preset();
    const scriptFor = (seat: Seat) => {
      const info = this.pickedScript(seat);
      const presetScript = preset === null ? undefined : presetSeat(preset, seat);
      return info === null
        ? null
        : { info, params: presetScript?.script.id === info.id ? presetScript.params : undefined };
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
    });
    label.append(name, select);
    return label;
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

function presetSeat(preset: Preset, seat: Seat): SeatScript<ScriptInfo> | undefined {
  return seat === "defender" ? preset.defender : preset.teammates?.[seat];
}
