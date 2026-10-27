import type { MenuOption } from "./menu-options";

// how far the pointer can drift outside the menu before it closes, as in OSRS
const CLOSE_MARGIN = 10;

/** An OSRS-style right-click menu that closes when the pointer leaves it. */
export class ContextMenu {
  private readonly element: HTMLElement;

  constructor(
    container: HTMLElement,
    private readonly choose: (option: MenuOption) => void,
  ) {
    this.element = document.createElement("div");
    this.element.className = "context-menu";
    this.element.hidden = true;
    container.append(this.element);
    document.addEventListener("pointermove", (event) => this.closeIfFar(event));
  }

  open(options: readonly MenuOption[], x: number, y: number): void {
    const title = document.createElement("div");
    title.className = "context-menu__title";
    title.textContent = "Choose Option";
    const entries = options.map((option) => {
      const entry = document.createElement("button");
      entry.type = "button";
      entry.className = "context-menu__entry";
      entry.textContent = option.label;
      entry.addEventListener("pointerdown", (event) => {
        event.stopPropagation();
        this.close();
        this.choose(option);
      });
      return entry;
    });
    this.element.replaceChildren(title, ...entries);
    this.element.hidden = false;
    this.element.style.left = `${x - this.element.offsetWidth / 2}px`;
    this.element.style.top = `${y}px`;
  }

  close(): void {
    this.element.hidden = true;
  }

  private closeIfFar(event: PointerEvent): void {
    if (this.element.hidden) {
      return;
    }
    const box = this.element.getBoundingClientRect();
    const outside =
      event.clientX < box.left - CLOSE_MARGIN ||
      event.clientX > box.right + CLOSE_MARGIN ||
      event.clientY < box.top - CLOSE_MARGIN ||
      event.clientY > box.bottom + CLOSE_MARGIN;
    if (outside) {
      this.close();
    }
  }
}
