import type { Point } from "../render/camera";

// the client's default drag delay of 5 client cycles, which RuneLite's Anti Drag plugin raises
const DRAG_DELAY_MS = 100;
const DRAG_DISTANCE = 5;

/** What releasing a held inventory item does: click it, or move it to another slot. */
export type DragResult = { readonly kind: "click" } | { readonly kind: "swap"; readonly from: number; readonly to: number };

/**
 * Tracks an inventory item held down with the mouse. As in the client, a press becomes a drag once held long enough
 * and moved far enough. Otherwise the release clicks the item.
 */
export class ItemDrag {
  private held: { readonly slot: number; readonly from: Point; readonly since: number } | null = null;
  private dragging = false;
  private at: Point = { x: 0, y: 0 };

  get isHeld(): boolean {
    return this.held !== null;
  }

  /** The dragged slot and how far its item has moved, once the press has become a drag. */
  get dragged(): { readonly slot: number; readonly offset: Point } | null {
    if (this.held === null || !this.dragging) {
      return null;
    }
    return { slot: this.held.slot, offset: { x: this.at.x - this.held.from.x, y: this.at.y - this.held.from.y } };
  }

  press(slot: number, point: Point, time: number): void {
    this.held = { slot, from: point, since: time };
    this.dragging = false;
    this.at = point;
  }

  move(point: Point, time: number): void {
    const held = this.held;
    if (held === null) {
      return;
    }
    this.at = point;
    const far = Math.abs(point.x - held.from.x) > DRAG_DISTANCE || Math.abs(point.y - held.from.y) > DRAG_DISTANCE;
    this.dragging ||= far && time - held.since >= DRAG_DELAY_MS;
  }

  /** Lets go over the slot, if any. A drag that ends off the inventory or on its own slot does nothing. */
  release(slot: number | null, point: Point, time: number): DragResult | null {
    const held = this.held;
    if (held === null) {
      return null;
    }
    this.move(point, time);
    const dragging = this.dragging;
    this.cancel();
    if (!dragging) {
      return { kind: "click" };
    }
    return slot === null || slot === held.slot ? null : { kind: "swap", from: held.slot, to: slot };
  }

  cancel(): void {
    this.held = null;
    this.dragging = false;
  }
}
