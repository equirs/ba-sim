import { seatLabel, seatsOf, type ScrollOrder, type Seat } from "../../sim/player/scroll-order";
import { option, required } from "../dom";

// the defender's slot, last in every order
const DEFENDER_SLOT = "5";

/** The POV picker. It picks a slot of the scroll order, so the pick stays with the slot when the order changes. */
export class SeatSelect {
  private readonly select: HTMLSelectElement;

  constructor(root: HTMLElement) {
    this.select = required<HTMLSelectElement>(root, "[data-setting=seat]");
    this.show("AAHCD");
  }

  /** The picked slot, from 1. */
  get slot(): number {
    return Number(this.select.value);
  }

  /** Returns the seat in the picked slot of the scroll order. */
  seatIn(order: ScrollOrder): Seat {
    return seatsOf(order)[this.slot - 1]!;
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
}
