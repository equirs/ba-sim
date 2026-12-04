import type { ScriptInfo } from "../../sim/scripting/script-info";
import { option, optionGroup } from "../dom";

/** The script picker value for a seat that plays idle. */
export const IDLE = "";

/** Returns the script picker's options: idle, the scripts for the wave, then the ones for other waves. */
export function scriptOptions(scripts: readonly ScriptInfo[], wave: number): HTMLElement[] {
  const forWave = scripts.filter((info) => info.waves.includes(wave));
  const others = scripts.filter((info) => !info.waves.includes(wave));
  return [
    option(IDLE, "Idle"),
    optionGroup(
      `Wave ${wave}`,
      forWave.map((info) => option(info.id, info.name)),
    ),
    optionGroup(
      "Other waves",
      others.map((info) => option(info.id, `${info.name} (${wavesOf(info)})`)),
    ),
  ];
}

/** Returns the waves the script plays, e.g. "waves 6, 9". */
export function wavesOf(info: ScriptInfo): string {
  return `${info.waves.length === 1 ? "wave" : "waves"} ${info.waves.join(", ")}`;
}
