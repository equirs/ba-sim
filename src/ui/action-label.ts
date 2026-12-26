import type { Game } from "../sim/game";
import { targetLabel } from "../sim/log/target-label";
import type { Player } from "../sim/player/player";
import type { StallName } from "../sim/wave/stalls";

// the words the side panel shortens in actions
const SHORT_WORDS: Readonly<Record<string, string>> = {
  poisoned: "pois",
  attacker: "att",
  collector: "coll",
  defender: "def",
  dispenser: "disp",
  east: "e",
  west: "w",
};

// the first words it shortens in stalls
const SHORT_STALLS: Readonly<Record<string, string>> = {
  achievement: "achiev",
  agility: "agil",
  attack: "att",
  construction: "constr",
  cooking: "cook",
  crafting: "craft",
  defence: "def",
  elemental: "ele",
  firemaking: "fm",
  fletching: "fletch",
  herblore: "herb",
  hitpoints: "hp",
  prayer: "pray",
  runecrafting: "rc",
  smithing: "smith",
  strength: "str",
  woodcutting: "wc",
};

/** Returns what the player is doing, e.g. "Repairing E trap" or "Take pois tofu", with the menu's op names shortened. */
export function actionLabel(game: Game, player: Player): string {
  const { activity } = player;
  if (activity?.kind === "stall") {
    return stallLabel(activity.stall);
  }
  return fullLabel(game, player).replace(/[a-z]+/gi, (word) => {
    const short = SHORT_WORDS[word.toLowerCase()];
    return short === undefined ? word : /^[A-Z]/.test(word) ? capitalized(short) : short;
  });
}

function fullLabel(game: Game, player: Player): string {
  const { activity } = player;
  switch (activity?.kind) {
    case "repair":
      return `Repairing ${activity.trap.name}`;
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

/** Returns the stall's name as the panel writes it, e.g. "Herb cape". */
export function stallLabel(name: StallName): string {
  const [first, ...rest] = name.split("-");
  return capitalized([SHORT_STALLS[first!] ?? first, ...rest].join(" "));
}

function capitalized(text: string): string {
  return `${text.charAt(0).toUpperCase()}${text.slice(1)}`;
}
