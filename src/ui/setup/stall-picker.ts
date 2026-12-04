import { STALLS, type StallName } from "../../sim/wave/stalls";
import { option, optionGroup } from "../dom";

const DEFAULT_STALL: StallName = "herblore-cape";

/** Fills the picker with every stall, skillcapes first, and picks the Herblore cape. */
export function fillStallPicker(select: HTMLSelectElement): void {
  const names = Object.keys(STALLS) as StallName[];
  const options = (cape: boolean) =>
    names
      .filter((name) => (STALLS[name].cape === true) === cape)
      // the group names capes, so their options leave it out
      .map((name) => option(name, `${stallLabel(name).replace(/ cape$/, "")} (${STALLS[name].ticks}t)`));
  select.append(optionGroup("Skillcapes", options(true)), optionGroup("Other", options(false)));
  select.value = DEFAULT_STALL;
}

/** Returns the stall's name as the panel writes it, e.g. "Herblore cape". */
export function stallLabel(name: StallName): string {
  const words = name.replaceAll("-", " ");
  return `${words.charAt(0).toUpperCase()}${words.slice(1)}`;
}
