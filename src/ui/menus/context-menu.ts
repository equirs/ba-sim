import type { Command } from "../../sim/commands/commands";
import { menuLabel, type MenuOption, type MenuText } from "./menu-options";

// how far the pointer can drift outside the menu before it closes, as in OSRS
const CLOSE_MARGIN = 10;

export interface MenuEntry extends MenuText {
  readonly select: () => void;
  /** The command the entry queues, if any. */
  readonly command?: Command;
  /** The lines that open beside this one on hover. */
  readonly submenu?: readonly MenuEntry[];
}

/** Returns the menu's lines for the options, each choosing its option when picked. */
export function menuEntries(options: readonly MenuOption[], choose: (option: MenuOption) => void): MenuEntry[] {
  return options.map((option) => ({
    action: option.action,
    ...(option.actionColor === undefined ? {} : { actionColor: option.actionColor }),
    target: option.target,
    ...(option.using === undefined ? {} : { using: option.using }),
    ...(option.command === null ? {} : { command: option.command }),
    select: () => choose(option),
  }));
}

/** An OSRS-style right-click menu that closes when the pointer leaves it. */
export class ContextMenu {
  private readonly element: HTMLElement;
  private readonly sub: HTMLElement;

  constructor(private readonly container: HTMLElement) {
    this.element = menuElement();
    this.sub = menuElement();
    container.append(this.element, this.sub);
    document.addEventListener("pointermove", (event) => this.closeIfFar(event));
  }

  open(entries: readonly MenuEntry[], x: number, y: number): void {
    this.sub.hidden = true;
    this.fill(this.element, "Choose Option", entries, (entry, line) => this.showSubmenu(entry, line));
    this.element.hidden = false;
    this.element.style.left = `${x - this.element.offsetWidth / 2}px`;
    this.element.style.top = `${y}px`;
  }

  close(): void {
    this.element.hidden = true;
    this.sub.hidden = true;
  }

  private fill(
    menu: HTMLElement,
    titleText: string,
    entries: readonly MenuEntry[],
    onEnter: (entry: MenuEntry, line: HTMLElement) => void,
  ): void {
    const title = document.createElement("div");
    title.className = "context-menu__title";
    title.textContent = titleText;
    const buttons = entries.map((entry) => {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "context-menu__entry";
      button.textContent = entry.submenu === undefined ? menuLabel(entry) : `${menuLabel(entry)} >`;
      button.addEventListener("pointerenter", () => onEnter(entry, button));
      button.addEventListener("pointerdown", (event) => {
        event.stopPropagation();
        this.close();
        entry.select();
      });
      return button;
    });
    menu.replaceChildren(title, ...buttons);
  }

  // beside the line, or on the menu's other side when that would pass the container's edge
  private showSubmenu(entry: MenuEntry, line: HTMLElement): void {
    this.sub.hidden = entry.submenu === undefined;
    if (entry.submenu === undefined) {
      return;
    }
    this.fill(this.sub, entry.target?.name ?? "", entry.submenu, () => {});
    const right = this.element.offsetLeft + this.element.offsetWidth;
    const fits = right + this.sub.offsetWidth <= this.container.clientWidth;
    this.sub.style.left = `${fits ? right : this.element.offsetLeft - this.sub.offsetWidth}px`;
    this.sub.style.top = `${this.element.offsetTop + line.offsetTop}px`;
  }

  private closeIfFar(event: PointerEvent): void {
    if (!this.element.hidden && !isNear(this.element, event) && (this.sub.hidden || !isNear(this.sub, event))) {
      this.close();
    }
  }
}

function menuElement(): HTMLElement {
  const element = document.createElement("div");
  element.className = "context-menu";
  element.hidden = true;
  return element;
}

function isNear(element: HTMLElement, event: PointerEvent): boolean {
  const box = element.getBoundingClientRect();
  return (
    event.clientX >= box.left - CLOSE_MARGIN &&
    event.clientX <= box.right + CLOSE_MARGIN &&
    event.clientY >= box.top - CLOSE_MARGIN &&
    event.clientY <= box.bottom + CLOSE_MARGIN
  );
}
