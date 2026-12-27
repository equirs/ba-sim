import { PickStore, type Picks } from "../script-library/team-picks";
import { SCROLL_ORDERS, type ScrollOrder } from "../sim/player/scroll-order";
import { savedSettings } from "../ui/settings/saved-settings";

/** The team the game window saved: its wave, scroll order and picks, and the POV's slot. */
export interface SavedTeam {
  readonly wave: number;
  readonly order: ScrollOrder;
  /** From 1, the scroller, to 5, the defender. */
  readonly slot: number;
  readonly picks: Picks;
}

/** Loads the saved team, and saves a wave for the game window too. */
export interface TeamSource {
  load(): SavedTeam;
  saveWave(wave: number): void;
}

const SLOTS = ["1", "2", "3", "4", "5"];

/** Returns the saved team, starting at the slot given (e.g. from the page's address) or else the POV's. */
export function savedTeam(storage: Storage | null, slot: string | null): SavedTeam {
  const settings = savedSettings(storage);
  const order = settings["scroll-order"];
  const shown = [slot, settings.seat].find((value) => typeof value === "string" && SLOTS.includes(value));
  return {
    wave: Number(settings.wave ?? 1),
    order: typeof order === "string" && order in SCROLL_ORDERS ? (order as ScrollOrder) : "AAHCD",
    slot: Number(shown ?? 5),
    picks: new PickStore(storage).load() ?? {},
  };
}
