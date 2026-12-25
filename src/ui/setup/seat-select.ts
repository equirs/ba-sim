import { seatLabel, seatsOf, type ScrollOrder, type Seat } from "../../sim/player/scroll-order";
import { isTextField, option, required } from "../dom";

// the defender's slot, last in every order
const DEFENDER_SLOT = "5";

// Ctrl with these keys moves the pick by one slot
const SLOT_STEPS: Record<string, number> = { ArrowUp: -1, ArrowDown: 1 };

/** The POV picker. It picks a slot of the scroll order, so the pick stays with the slot when the order changes. */
export class SeatSelect {
  private readonly select: HTMLSelectElement;

  constructor(root: HTMLElement) {
    this.select = required<HTMLSelectElement>(root, "[data-setting=seat]");
    this.show("AAHCD");
    // capture runs before a focused select moves its own pick
    window.addEventListener("keydown", (event) => this.onKeyDown(event), { capture: true });
  }

  get slot(): number {
    return Number(this.select.value);
  }

  /** Returns the seat in the picked slot of the scroll order. */
  seatIn(order: ScrollOrder): Seat {
    return seatsOf(order)[this.slot - 1]!;
  }

  /** Picks the seat of the scroll order, as if in the picker. */
  pick(order: ScrollOrder, seat: Seat): void {
    this.show(order);
    this.select.value = String(seatsOf(order).indexOf(seat) + 1);
    this.select.dispatchEvent(new Event("change", { bubbles: true }));
  }

  /** Moves the pick by a number of slots, wrapping at the ends. */
  move(steps: number): void {
    const count = this.select.options.length;
    this.select.selectedIndex = (this.select.selectedIndex + steps + count) % count;
    // settings save from a listener further up the page
    this.select.dispatchEvent(new Event("change", { bubbles: true }));
  }

  /** Lists the order's seats by name, keeping the picked slot. */
  show(order: ScrollOrder): void {
    const picked = this.select.value;
    this.select.replaceChildren(...seatsOf(order).map((seat, i) => option(String(i + 1), seatLabel(order, seat))));
    this.select.value = ["1", "2", "3", "4", "5"].includes(picked) ? picked : DEFENDER_SLOT;
  }

  onChange(listener: () => void): void {
    this.select.addEventListener("change", listener);
  }

  private onKeyDown(event: KeyboardEvent): void {
    const step = SLOT_STEPS[event.key];
    if (!event.ctrlKey || step === undefined || isTextField(event.target)) {
      return;
    }
    event.preventDefault();
    event.stopPropagation();
    this.move(step);
  }
}
