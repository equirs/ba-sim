import { ITEM_COLORS } from "../render/palette";
import type { Timeline } from "../timeline";
import { INVENTORY_SIZE } from "../sim/inventory";
import { ITEM_NAMES, type ItemKind } from "../sim/items";

/** A 4-column OSRS inventory where clicking an item drops it and shift-clicking food destroys it, as defenders set up with menu swaps. */
export class InventoryPanel {
  private readonly slots: HTMLButtonElement[];
  private shown: (ItemKind | null)[] = [];

  constructor(
    root: HTMLElement,
    private readonly timeline: Timeline,
  ) {
    this.slots = Array.from({ length: INVENTORY_SIZE }, (_, slot) => {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "inventory__slot";
      // OSRS acts on mouse down, not on release
      button.addEventListener("pointerdown", (event) => {
        timeline.push({ type: event.shiftKey ? "destroy" : "drop", slot });
      });
      return button;
    });
    root.replaceChildren(...this.slots);
  }

  update(): void {
    const items = this.timeline.game.defender.inventory.slots;
    items.forEach((item, slot) => {
      if (this.shown[slot] !== item) {
        this.paintSlot(this.slots[slot]!, item);
      }
    });
    this.shown = [...items];
  }

  private paintSlot(button: HTMLButtonElement, item: ItemKind | null): void {
    button.textContent = item === null ? "" : ITEM_NAMES[item];
    button.style.setProperty("--item-color", item === null ? "transparent" : ITEM_COLORS[item]);
    button.disabled = item === null || item === "horn";
  }
}
