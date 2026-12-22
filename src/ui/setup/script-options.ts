import type { ScriptInfo } from "../../sim/scripting/script-info";
import { option } from "../dom";

/** The script picker value for a seat that plays idle. */
export const IDLE = "";

/** Returns the script picker's options: idle, then the scripts. */
export function scriptOptions(scripts: readonly ScriptInfo[]): HTMLElement[] {
  return [option(IDLE, "Idle"), ...scripts.map((info) => option(info.id, info.name))];
}
