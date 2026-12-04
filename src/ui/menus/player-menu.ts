import type { Game } from "../../sim/game";
import { levelSuffix, PLAYER_COMBAT_LEVEL } from "../combat-level";
import type { MenuTarget } from "./menu-options";

/**
 * Returns a player's menu target as the client writes it: the name in white, then the combat level after two spaces,
 * e.g. "Main Attacker  (level-126)".
 */
export function playerTarget(game: Game, index: number): MenuTarget {
  return { name: game.participants[index]!.name, kind: "player", suffix: levelSuffix(PLAYER_COMBAT_LEVEL) };
}
