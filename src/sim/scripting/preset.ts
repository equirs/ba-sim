import { seatsOf, type ScrollOrder, type Seat, type TeammateSeat } from "../scroll-order";
import {
  paramValues,
  scriptOf,
  type DefenderScriptInfo,
  type ParamValues,
  type TeammateScriptInfo,
} from "./script-info";
import type { ScriptedWave, Teammate } from "./scripted-game";

/** A seat's script, with parameters that differ from its defaults. */
export interface SeatScript<Info> {
  readonly script: Info;
  readonly params?: Partial<ParamValues>;
}

/** A team plan for a wave: a script per filled seat, and the scroll order that places them. */
export interface Preset {
  readonly name: string;
  readonly wave: number;
  /** Tells the whole team what each player does. */
  readonly summary: string;
  readonly scrollOrder: ScrollOrder;
  readonly defender: SeatScript<DefenderScriptInfo>;
  /** Seats left out stay empty. */
  readonly teammates?: Partial<Record<TeammateSeat, SeatScript<TeammateScriptInfo>>>;
}

/** Changes to a preset picked in the UI. */
export interface PresetChoices {
  readonly scrollOrder?: ScrollOrder;
  readonly params?: Partial<Record<Seat, Partial<ParamValues>>>;
}

export interface PresetWave extends ScriptedWave {
  readonly name: string;
  readonly wave: number;
  readonly teammates: readonly Teammate[];
  readonly spawnCombatNpcs: true;
}

/** Returns the scripts that play the preset. Teammates whose seat the scroll order lacks are left out. */
export function presetWave(preset: Preset, choices: PresetChoices = {}): PresetWave {
  const scrollOrder = choices.scrollOrder ?? preset.scrollOrder;
  const { defender, teammates = {} } = preset;
  const seats = seatsOf(scrollOrder);
  const filled = Object.entries(teammates) as [TeammateSeat, SeatScript<TeammateScriptInfo>][];
  return {
    name: preset.name,
    wave: preset.wave,
    scrollOrder,
    spawnCombatNpcs: true,
    script: scriptOf(defender.script, seatParams(defender, choices.params?.defender)),
    teammates: filled
      .filter(([seat]) => seats.includes(seat))
      .map(([seat, chosen]): Teammate => ({
        seat,
        script: scriptOf(chosen.script, seatParams(chosen, choices.params?.[seat])),
      })),
  };
}

function seatParams({ script, params }: SeatScript<DefenderScriptInfo | TeammateScriptInfo>, chosen = {}): ParamValues {
  return paramValues(script.params, { ...params, ...chosen });
}
