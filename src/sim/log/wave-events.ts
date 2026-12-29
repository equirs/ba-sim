import type { Game } from "../game";
import type { Player } from "../player/player";
import type { ScrollerInterface, ScrollerInterfaces } from "../wave/scroller-interfaces";
import { itemName } from "./target-label";
import { record } from "./wave-log";

const INTERFACE_NAMES = {
  prayer: "prayer message box",
  shrink: "shrink-me-quick message box",
  "pet-rock": "pet rock dialog",
} as const;

/** Logs the wave's current calls, one per role that hears one. */
export function recordCalls(game: Game): void {
  const { call, poisonCall, eggCall, attackCall } = game;
  record(
    game,
    "Wave",
    `rolls ${attackCall}, ${itemName(eggCall)}s, drop ${itemName(call)}, and ${itemName(poisonCall)}`,
    "wave",
  );
}

/** Logs a player's interfaces as they open and close: the teammate's, or else the scroller's. */
export function watchInterfaces(game: Game, interfaces: ScrollerInterfaces, teammate?: Player): void {
  const recordChange = (shown: ScrollerInterface | null, change: string) => {
    const owner = teammate ?? game.participants.find((seat) => seat.scroller)?.player;
    if (shown !== null) {
      record(game, owner ?? "Scroller", `${change} the ${interfaceName(shown)}`, "stall");
    }
  };
  interfaces.onChange = (closed, opened) => {
    recordChange(closed, "closes");
    recordChange(opened, "opens");
  };
}

function interfaceName({ kind, item }: ScrollerInterface): string {
  if (kind !== "first" && kind !== "second") {
    return INTERFACE_NAMES[kind];
  }
  return `${kind} interface of the ${item === null ? "item" : itemName(item)}`;
}
