import { destroyConfirmKey } from "../../gui/interfaces/destroy-confirm-interface";
import type { Timeline } from "../../timeline";
import { isTextField } from "../dom";

/** Answers the viewed player's open destroy confirm with the client's keys: 1 or Y for Yes, 2 or N for No. */
export function bindDestroyConfirmKeys(timeline: Timeline): void {
  window.addEventListener("keydown", (event) => {
    const yes = destroyConfirmKey(event.key);
    const open = timeline.player.destroyConfirm?.destroysOn === null;
    if (yes !== null && open && !event.repeat && !event.ctrlKey && !event.altKey && !isTextField(event.target)) {
      timeline.push({ type: "confirm-destroy", yes });
    }
  });
}
