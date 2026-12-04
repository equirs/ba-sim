import type { SuffixRun } from "./menus/menu-options";

/** Every player's combat level, since the sim stands in for maxed accounts. */
export const PLAYER_COMBAT_LEVEL = 126;

/**
 * Returns the " (level-N)" the client writes after a player's or NPC's name, colored by how the level compares to the
 * viewer's (client `xl` and `ap.fc`). The space before it makes two after the name.
 */
export function levelSuffix(level: number): SuffixRun[] {
  return [{ text: ` (level-${level})`, color: levelColor(PLAYER_COMBAT_LEVEL - level) }];
}

// green for targets well below the viewer, through yellow at the same level, to red well above
function levelColor(gap: number): string {
  if (gap < 0) {
    return gap < -9 ? "#ff0000" : gap < -6 ? "#ff3000" : gap < -3 ? "#ff7000" : "#ffb000";
  }
  if (gap > 0) {
    return gap > 9 ? "#00ff00" : gap > 6 ? "#40ff00" : gap > 3 ? "#80ff00" : "#c0ff00";
  }
  return "#ffff00";
}
