import type { ClientGui } from "../../gui/client-gui";
import { LoadoutSession } from "../../gui/interfaces/loadout-session";
import { LoadoutWindow, type LoadoutButton } from "../../gui/interfaces/loadout-window";
import { defaultLoadout, parseLoadouts, seatLoadout, type LoadoutSeat } from "../../sim/player/attacker-loadout";
import type { Seat } from "../../sim/player/scroll-order";
import { flashLabel } from "../settings/clipboard";
import { required } from "../dom";
import { LoadoutEditor } from "./loadout-editor";
import { readOptions } from "../settings/settings-panel";

const LOADOUT_SEATS: Partial<Record<Seat, LoadoutSeat>> = { "main attacker": "main", "2nd attacker": "second" };

/**
 * Binds Edit loadout, which opens the viewed attacker's loadout over the game view. Save keeps it in the settings and
 * restarts the wave with it. A loadout saved as the seat's default is dropped, so the forcing kit setting applies.
 * Returns an update that shows the button only while an attacker is viewed.
 */
export function bindLoadoutButton(
  root: HTMLElement,
  parts: {
    readonly gui: () => ClientGui | null;
    readonly seat: () => Seat;
    readonly pause: () => void;
    readonly restart: () => void;
  },
): () => void {
  const button = required<HTMLButtonElement>(root, "[data-loadout=edit]");
  const row = button.parentElement!;
  const field = required<HTMLInputElement>(root, "[data-setting=attacker-loadouts]");
  let open: { readonly session: LoadoutSession; readonly seat: LoadoutSeat } | null = null;
  const show = (gui: ClientGui, seat: LoadoutSeat) => {
    const session = loadoutSession({ root, field, restart: parts.restart }, gui, seat);
    gui.loadout = session;
    open = { session, seat };
  };
  button.addEventListener("click", () => {
    const gui = parts.gui();
    const seat = LOADOUT_SEATS[parts.seat()];
    if (gui === null || seat === undefined) {
      flashLabel(button, "Needs the client interface");
      return;
    }
    parts.pause();
    show(gui, seat);
  });
  // a seat change drops unsaved edits: the window closes, or opens the new attacker's loadout
  const followSeat = (seat: LoadoutSeat | undefined) => {
    const gui = parts.gui();
    if (open === null || gui === null || gui.loadout !== open.session) {
      open = null;
      return;
    }
    if (seat === open.seat) {
      return;
    }
    if (seat === undefined) {
      gui.loadout = null;
      open = null;
    } else {
      show(gui, seat);
    }
  };
  return () => {
    const seat = LOADOUT_SEATS[parts.seat()];
    followSeat(seat);
    const hidden = seat === undefined;
    if (row.hidden !== hidden) {
      row.hidden = hidden;
    }
  };
}

// the seat's loadout window, whose Save writes the loadout to the settings field and restarts the wave
function loadoutSession(
  {
    root,
    field,
    restart,
  }: { readonly root: HTMLElement; readonly field: HTMLInputElement; readonly restart: () => void },
  gui: ClientGui,
  seat: LoadoutSeat,
): LoadoutSession {
  const options = readOptions(root);
  const fallback = defaultLoadout(seat);
  const editor = new LoadoutEditor(seat, seatLoadout(options, seat === "main"));
  const act = (action: LoadoutButton) => {
    if (action === "reset") {
      editor.reset(fallback);
      return;
    }
    gui.loadout = null;
    if (action === "save") {
      const loadouts = parseLoadouts(field.value);
      const same = JSON.stringify(editor.loadout) === JSON.stringify(fallback);
      field.value = JSON.stringify({ ...loadouts, [seat]: same ? undefined : editor.loadout });
      field.dispatchEvent(new Event("change", { bubbles: true }));
      restart();
    }
  };
  return new LoadoutSession(new LoadoutWindow(editor), act);
}
