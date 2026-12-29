import { required, savedFlag, saveFlag } from "../dom";
import { isCompact } from "./touch-screen";

const STORAGE_KEY = "ba-sim.side-collapsed";

/** What the collapsed panel's buttons do. */
export interface StripActions {
  readonly restart: () => void;
  /** Moves the POV by a number of slots in the scroll order. */
  readonly movePov: (steps: number) => void;
}

// binds the buttons shown only while the panel is collapsed
function bindStrip(side: HTMLElement, { restart, movePov }: StripActions): void {
  const bind = (name: string, action: () => void) =>
    required(side, `[data-strip=${name}]`).addEventListener("click", action);
  bind("restart", restart);
  bind("pov-up", () => movePov(-1));
  bind("pov-down", () => movePov(1));
}

/**
 * Binds the button that collapses the side panel to a strip and expands it again. The state is saved. Until then, it's
 * collapsed where the panel covers the game.
 */
export function bindSideCollapse(side: HTMLElement, storage: Storage | null, actions: StripActions): void {
  const button = required<HTMLButtonElement>(side, "[data-side=toggle]");
  const show = (collapsed: boolean) => {
    side.classList.toggle("side--collapsed", collapsed);
    button.title = collapsed ? "Expand side panel" : "Collapse side panel";
    button.ariaLabel = button.title;
    button.ariaExpanded = String(!collapsed);
  };
  button.addEventListener("click", () => {
    const collapsed = !side.classList.contains("side--collapsed");
    show(collapsed);
    saveFlag(storage, STORAGE_KEY, collapsed);
  });
  bindStrip(side, actions);
  show(savedFlag(storage, STORAGE_KEY) ?? isCompact());
}
