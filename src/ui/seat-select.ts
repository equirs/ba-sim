import { SEAT_ROLES, seatName, type ScrollOrder, type Seat } from "../sim/scroll-order";
import { required } from "./dom";

/** The picker for the seat you play, which lists the seats of the scroll order in play. */
export class SeatSelect {
  private readonly select: HTMLSelectElement;

  constructor(root: HTMLElement) {
    this.select = required<HTMLSelectElement>(root, "[data-setting=seat]");
    // every seat at first, so the saved pick restores before the wave's scroll order is known
    this.show(Object.keys(SEAT_ROLES) as Seat[]);
  }

  selected(): Seat {
    return this.select.value as Seat;
  }

  /** Lists the seats by their names in the order, keeping the pick if they include it and picking the defender otherwise. */
  show(seats: readonly Seat[], order: ScrollOrder = "AAHCD"): void {
    const picked = this.select.value;
    this.select.replaceChildren(...seats.map((seat) => option(seat, seatName(order, seat))));
    this.select.value = seats.some((seat) => seat === picked) ? picked : "defender";
  }

  onChange(listener: (seat: Seat) => void): void {
    this.select.addEventListener("change", () => listener(this.selected()));
  }
}

function option(seat: Seat, name: string): HTMLOptionElement {
  const element = document.createElement("option");
  element.value = seat;
  element.textContent = name.charAt(0).toUpperCase() + name.slice(1);
  return element;
}
