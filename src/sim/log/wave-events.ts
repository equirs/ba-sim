import type { Game } from "../game";
import type { ScrollerInterface } from "../wave/scroller-interfaces";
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

/** Logs the scroller's interfaces as they open and close. */
export function watchInterfaces(game: Game): void {
  const recordChange = (shown: ScrollerInterface | null, change: string) => {
    const scroller = game.participants.find((seat) => seat.scroller);
    if (shown !== null) {
      record(game, scroller?.player ?? "Scroller", `${change} the ${interfaceName(shown)}`, "stall");
    }
  };
  game.schedule.interfaces.onChange = (closed, opened) => {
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
