import type { Game } from "../sim/game";
import { targetLabel } from "../sim/log/target-label";
import type { Player } from "../sim/player/player";
import type { StallName } from "../sim/wave/stalls";

/** Returns what the player is doing, e.g. "Repairing East trap" or "Shoot red → healer", with the menu's op names. */
export function actionLabel(game: Game, player: Player): string {
  const { activity } = player;
  switch (activity?.kind) {
    case "repair":
      return `Repairing ${activity.trap.name}`;
    case "stall":
      return stallLabel(activity.stall);
    case "shoot":
      return `Shoot ${activity.color} → ${activity.at}`;
    case "convert":
      return "Converting";
  }
  if (player.launcher !== null) {
    return "Launcher menu";
  }
  if (player.interaction !== null) {
    return targetLabel(game, player.interaction);
  }
  if (player.path.length === 0) {
    return "–";
  }
  return player.running ? "Running" : "Walking";
}

/** Returns the stall's name as the panel writes it, e.g. "Herblore cape". */
export function stallLabel(name: StallName): string {
  const words = name.replaceAll("-", " ");
  return `${words.charAt(0).toUpperCase()}${words.slice(1)}`;
}
