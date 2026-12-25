import type { Point } from "../render/camera";

const EDGE_MARGIN = 8;

/** Opens a small window with the content at the page position, until a press outside or Escape. */
export function openPopover(content: readonly HTMLElement[], at: Point): void {
  const popover = document.createElement("div");
  popover.className = "popover";
  popover.append(...content);
  document.body.append(popover);
  popover.style.left = `${Math.max(EDGE_MARGIN, Math.min(at.x, innerWidth - popover.offsetWidth - EDGE_MARGIN))}px`;
  popover.style.top = `${Math.max(EDGE_MARGIN, Math.min(at.y, innerHeight - popover.offsetHeight - EDGE_MARGIN))}px`;

  const pressed = (event: PointerEvent) => {
    if (!popover.contains(event.target as Node)) {
      close();
    }
  };
  const keyed = (event: KeyboardEvent) => {
    if (event.key === "Escape") {
      close();
    }
  };
  const close = () => {
    popover.remove();
    document.removeEventListener("pointerdown", pressed, true);
    document.removeEventListener("keydown", keyed);
  };
  // the capture phase of the press that opened the popover has already passed
  document.addEventListener("pointerdown", pressed, true);
  document.addEventListener("keydown", keyed);
}
