/** Binds the buttons that open the settings and plugins views over the side panel, and their close buttons. */
export function bindSideViews(root: HTMLElement): void {
  const views = [...root.querySelectorAll<HTMLElement>("[data-view]")];
  const show = (name: string | null) => {
    for (const view of views) {
      view.hidden = view.dataset.view !== name;
    }
  };
  for (const button of root.querySelectorAll<HTMLElement>("[data-open]")) {
    button.addEventListener("click", () => show(button.dataset.open ?? null));
  }
  for (const button of root.querySelectorAll<HTMLElement>("[data-close]")) {
    button.addEventListener("click", () => show(null));
  }
}
