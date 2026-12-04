import type { MenuOption } from "../../ui/menus/menu-options";

// the compass's options as client script 7045 sets them, and the yaw each faces (script 1050), clockwise from north
const LOOKS: readonly (readonly [string, number])[] = [
  ["Look North", 0],
  ["Look East", Math.PI / 2],
  ["Look South", Math.PI],
  ["Look West", (3 * Math.PI) / 2],
];

/** Returns the compass's options, each turning the camera at once and keeping its pitch. */
export function compassOptions(look: (yaw: number) => void): MenuOption[] {
  return LOOKS.map(([action, yaw]) => ({ action, target: null, command: null, act: () => look(yaw) }));
}
