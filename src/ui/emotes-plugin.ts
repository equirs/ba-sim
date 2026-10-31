import { EMOTES } from "../gui/emote-list";
import type { EmoteScrollMode } from "../gui/emotes-tab";
import { required } from "./dom";

// every player has sit down
const DEFAULT_EMOTE = "Sit down";

/** The Emotes plugin's settings: the emote the emotes tab scrolls to when it resets, and where it places it. */
export class EmotesPlugin {
  private readonly emote: HTMLSelectElement;
  private readonly mode: HTMLSelectElement;

  constructor(root: HTMLElement) {
    this.emote = required<HTMLSelectElement>(root, "[data-setting=emote-scroll-to]");
    this.mode = required<HTMLSelectElement>(root, "[data-setting=emote-scroll-mode]");
    this.emote.append(
      ...EMOTES.map(({ name }) => {
        const option = document.createElement("option");
        option.value = name;
        option.textContent = name;
        option.selected = name === DEFAULT_EMOTE;
        return option;
      }),
    );
  }

  /** Returns the emote to scroll to and where, or null when scrolling is off. */
  scrollTo(): { readonly emote: number; readonly mode: EmoteScrollMode } | null {
    const emote = EMOTES.findIndex(({ name }) => name === this.emote.value);
    return this.mode.value === "" ? null : { emote, mode: this.mode.value as EmoteScrollMode };
  }

  onChange(listener: () => void): void {
    this.emote.addEventListener("change", listener);
    this.mode.addEventListener("change", listener);
  }
}
