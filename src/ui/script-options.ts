import type { ScriptLibrary } from "../scripts/script-library";
import type { ScriptInfo } from "../sim/scripting/script-info";
import { option } from "./dom";

/** The script picker value for a seat that plays idle. */
export const IDLE = "";

/** Returns the picker options for the scripts: idle, then built-in and your scripts in groups. */
export function scriptOptions(library: ScriptLibrary, scripts: readonly ScriptInfo[]): HTMLElement[] {
  const yours = new Set(library.user.map((script) => script.info));
  return [
    option(IDLE, "Idle"),
    group(
      "Built-in",
      scripts.filter((info) => !yours.has(info)),
    ),
    group(
      "Yours",
      scripts.filter((info) => yours.has(info)),
    ),
  ];
}

function group(label: string, scripts: readonly ScriptInfo[]): HTMLOptGroupElement {
  const element = document.createElement("optgroup");
  element.label = label;
  element.hidden = scripts.length === 0;
  element.append(...scripts.map((info) => option(info.id, info.name)));
  return element;
}
