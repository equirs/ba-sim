import { ITEM_COLORS } from "../render/palette";
import type { DisplayOptions } from "../render/view";
import type { Timeline } from "../timeline";
import { INVENTORY_SIZE } from "../sim/inventory";
import { ITEM_NAMES, type ItemKind } from "../sim/items";
import { ItemDrag } from "./item-drag";

/**
 * A 4-column OSRS inventory where clicking an item drops it and shift-clicking food destroys it, as defenders set up
 * with menu swaps. Items can be dragged to other slots, and clicks act on release as in the client.
 */
export class InventoryPanel {
  private readonly slots: HTMLButtonElement[];
  private readonly drag = new ItemDrag();
  private shown: string[] = [];

  constructor(
    root: HTMLElement,
    private readonly timeline: Timeline,
    private readonly display: DisplayOptions,
  ) {
    this.slots = Array.from({ length: INVENTORY_SIZE }, (_, slot) => {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "inventory__slot";
      button.addEventListener("pointerdown", (event) => this.press(event, slot));
      button.addEventListener("pointermove", (event) => this.drag.move(pointOf(event), event.timeStamp));
      button.addEventListener("pointerup", (event) => this.release(event));
      button.addEventListener("lostpointercapture", () => this.cancel());
      return button;
    });
    root.replaceChildren(...this.slots);
  }

  update(): void {
    const items = this.timeline.shownInventory;
    const called = this.display.highlightCalledFood ? this.timeline.game.call : null;
    const shown = items.map((item) => `${item}:${item === called}`);
    items.forEach((item, slot) => {
      if (this.shown[slot] !== shown[slot]) {
        this.paintSlot(this.slots[slot]!, item, item === called);
      }
    });
    this.shown = shown;
    const dragged = this.drag.dragged;
    this.slots.forEach((button, slot) => {
      const isDragged = slot === dragged?.slot;
      button.classList.toggle("inventory__slot--dragged", isDragged);
      button.style.translate = isDragged ? `${dragged.offset.x}px ${dragged.offset.y}px` : "";
    });
  }

  private press(event: PointerEvent, slot: number): void {
    if (event.button !== 0 || this.timeline.shownInventory[slot] === null) {
      return;
    }
    this.drag.press(slot, pointOf(event), event.timeStamp);
    (event.currentTarget as Element).setPointerCapture(event.pointerId);
  }

  private release(event: PointerEvent): void {
    const slot = this.slotUnder(event);
    const result = this.drag.release(slot, pointOf(event), event.timeStamp);
    if (result?.kind === "swap") {
      this.timeline.push({ type: "swap", from: result.from, to: result.to });
    } else if (result?.kind === "click" && slot !== null && isDroppable(this.timeline.shownInventory[slot] ?? null)) {
      this.timeline.push({ type: event.shiftKey ? "destroy" : "drop", slot });
    }
  }

  // the slot under the pointer, other than a dragged one, which follows the pointer
  private slotUnder(event: PointerEvent): number | null {
    const dragged = this.drag.dragged?.slot;
    const under = document.elementsFromPoint(event.clientX, event.clientY);
    const index = this.slots.findIndex((button, slot) => slot !== dragged && under.includes(button));
    return index === -1 ? null : index;
  }

  // e.g. when the browser takes over the pointer
  private cancel(): void {
    this.drag.cancel();
  }

  private paintSlot(button: HTMLButtonElement, item: ItemKind | null, called: boolean): void {
    button.textContent = item === null ? "" : ITEM_NAMES[item];
    button.style.setProperty("--item-color", item === null ? "transparent" : ITEM_COLORS[item]);
    button.classList.toggle("inventory__slot--idle", !isDroppable(item));
    button.classList.toggle("inventory__slot--called", called);
  }
}

// the horn's calls aren't simulated
function isDroppable(item: ItemKind | null): boolean {
  return item !== null && item !== "horn";
}

function pointOf(event: PointerEvent): { x: number; y: number } {
  return { x: event.clientX, y: event.clientY };
}
