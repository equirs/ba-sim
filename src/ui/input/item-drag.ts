import type { Point } from "../../render/camera";
import { DEFAULT_DRAG_DELAY } from "./anti-drag";

const CYCLE_MS = 20;
const DRAG_DISTANCE = 5;

/** What releasing a held inventory item does: click it, or move it to another slot. */
export type DragResult =
  { readonly kind: "click" } | { readonly kind: "swap"; readonly from: number; readonly to: number };

/**
 * Tracks an inventory item held down with the mouse. As in the client, a press becomes a drag once held for the drag
 * delay while the pointer is far enough from where it pressed. Otherwise the release clicks the item.
 */
export class ItemDrag {
  private pressed: { readonly slot: number; readonly from: Point; readonly since: number } | null = null;
  private dragging = false;
  private at: Point = { x: 0, y: 0 };

  /** Takes the drag delay in client cycles, read at each check. */
  constructor(private readonly delay: () => number = () => DEFAULT_DRAG_DELAY) {}

  /** The held slot and how far its item is drawn from it, which stays 0 until the press becomes a drag. */
  get held(): { readonly slot: number; readonly offset: Point } | null {
    return this.pressed === null ? null : (this.dragged ?? { slot: this.pressed.slot, offset: { x: 0, y: 0 } });
  }

  /** The dragged slot and how far its item has moved, once the press has become a drag. */
  get dragged(): { readonly slot: number; readonly offset: Point } | null {
    if (this.pressed === null || !this.dragging) {
      return null;
    }
    return {
      slot: this.pressed.slot,
      offset: { x: this.at.x - this.pressed.from.x, y: this.at.y - this.pressed.from.y },
    };
  }

  /** The held slot, and where and when the press began. */
  get pressedAt(): { readonly slot: number; readonly from: Point; readonly since: number } | null {
    return this.pressed;
  }

  /** Returns whether the press has been held longer than the drag delay. */
  heldPastDelay(time: number): boolean {
    return this.pressed !== null && time - this.pressed.since > this.delay() * CYCLE_MS;
  }

  press(slot: number, point: Point, time: number): void {
    this.pressed = { slot, from: point, since: time };
    this.dragging = false;
    this.at = point;
  }

  move(point: Point, time: number): void {
    if (this.pressed !== null) {
      this.at = point;
      this.check(time);
    }
  }

  /** Starts the drag once its time comes, which the client checks every cycle, even while the pointer rests. */
  check(time: number): void {
    const held = this.pressed;
    if (held === null) {
      return;
    }
    const { x, y } = this.at;
    const far = Math.abs(x - held.from.x) > DRAG_DISTANCE || Math.abs(y - held.from.y) > DRAG_DISTANCE;
    this.dragging ||= far && time - held.since >= this.delay() * CYCLE_MS;
  }

  /** Lets go over the slot, if any. A drag that ends off the inventory or on its own slot does nothing. */
  release(slot: number | null, point: Point, time: number): DragResult | null {
    const held = this.pressed;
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
    this.pressed = null;
    this.dragging = false;
  }
}
