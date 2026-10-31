import { seatName, seatsOf, type ScrollOrder, type Seat } from "../sim/scroll-order";
import { required } from "./dom";

// the defender's slot, last in every order
const DEFENDER_SLOT = "5";

/** The POV picker. It picks a slot of the scroll order, so the pick stays with the slot when the order changes. */
export class SeatSelect {
  private readonly select: HTMLSelectElement;

  constructor(root: HTMLElement) {
    this.select = required<HTMLSelectElement>(root, "[data-setting=seat]");
    this.show("AAHCD");
  }

  /** Returns the seat in the picked slot of the scroll order. */
  seatIn(order: ScrollOrder): Seat {
    return seatsOf(order)[Number(this.select.value) - 1]!;
  }

  /** Lists the order's seats by name, keeping the picked slot. */
  show(order: ScrollOrder): void {
    const picked = this.select.value;
    this.select.replaceChildren(...seatsOf(order).map((seat, i) => option(String(i + 1), seatName(order, seat))));
    this.select.value = ["1", "2", "3", "4", "5"].includes(picked) ? picked : DEFENDER_SLOT;
  }

  onChange(listener: () => void): void {
    this.select.addEventListener("change", listener);
  }
}

function option(slot: string, name: string): HTMLOptionElement {
  const element = document.createElement("option");
  element.value = slot;
  element.textContent = name.charAt(0).toUpperCase() + name.slice(1);
  return element;
}
