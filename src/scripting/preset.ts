import { scriptHealerPlan } from "./healer-plan";
import { seatsOf, type ScrollOrder, type Seat } from "../sim/player/scroll-order";
import { paramValues, scriptOf, type ParamValues, type ScriptInfo } from "./script-info";
import type { SeatScripts, Team } from "./run/scripted-game";

/** A seat's script, with parameters that differ from its defaults. */
export interface SeatScript<Info> {
  readonly script: Info;
  readonly params?: Partial<ParamValues>;
}

/** A team plan for a wave: a script per filled seat, and the scroll order that places them. */
export interface Preset {
  readonly name: string;
  readonly wave: number;
  readonly scrollOrder: ScrollOrder;
  /** Seats left out stay empty. */
  readonly seats: Partial<Record<Seat, SeatScript<ScriptInfo>>>;
}

/** Changes to a preset picked in the UI. */
export interface PresetChoices {
  readonly scrollOrder?: ScrollOrder;
  readonly params?: Partial<Record<Seat, Partial<ParamValues>>>;
}

export interface PresetWave extends Team {
  readonly name: string;
  readonly wave: number;
  readonly scrollOrder: ScrollOrder;
  readonly scripts: SeatScripts;
  readonly spawnCombatNpcs: true;
}

/** Returns the scripts that play the preset. Seats the scroll order lacks are left out. */
export function presetWave(preset: Preset, choices: PresetChoices = {}): PresetWave {
  const scrollOrder = choices.scrollOrder ?? preset.scrollOrder;
  const filled = Object.entries(preset.seats) as [Seat, SeatScript<ScriptInfo>][];
  const scripts = filled
    .filter(([seat]) => seatsOf(scrollOrder).includes(seat))
    .map(([seat, chosen]) => [seat, scriptOf(chosen.script, seatParams(chosen, choices.params?.[seat]))]);
  const healer = preset.seats.healer;
  return {
    name: preset.name,
    wave: preset.wave,
    scrollOrder,
    spawnCombatNpcs: true,
    scripts: Object.fromEntries(scripts) as SeatScripts,
    healerPlan:
      healer === undefined || !seatsOf(scrollOrder).includes("healer")
        ? null
        : scriptHealerPlan(healer.script, seatParams(healer, choices.params?.healer)),
  };
}

function seatParams({ script, params }: SeatScript<ScriptInfo>, chosen = {}): ParamValues {
  return paramValues(script.params, { ...params, ...chosen });
}
