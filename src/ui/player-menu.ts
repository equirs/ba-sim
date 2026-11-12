import type { Game } from "../sim/game";
import type { MenuTarget } from "./menu-options";

// the sim has no accounts, so every player stands in for a maxed one
const COMBAT_LEVEL = 126;
// the client's color for a level equal to the viewer's
const SAME_LEVEL_COLOR = "#ffff00";

/**
 * Returns a player's menu target as the client writes it: the name in white, then the combat level after two spaces,
 * e.g. "Main Attacker  (level-126)".
 */
export function playerTarget(game: Game, index: number): MenuTarget {
  return {
    name: game.participants[index]!.name,
    kind: "player",
    suffix: [{ text: ` (level-${COMBAT_LEVEL})`, color: SAME_LEVEL_COLOR }],
  };
}
