import { required, savedFlag, saveFlag } from "../dom";

const STORAGE_KEY = "ba-sim.side-collapsed";

/** Binds the button that collapses the side panel to a strip and expands it again. The state is saved. */
export function bindSideCollapse(side: HTMLElement, storage: Storage | null): void {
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
  show(savedFlag(storage, STORAGE_KEY) ?? false);
}
