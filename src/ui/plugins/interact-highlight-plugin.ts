import type { Rgba } from "../../render/view";
import { required } from "../dom";
import { isPluginOn } from "./plugin-switches";
import type { HighlightSection, InteractHighlightOptions } from "./interact-highlight";

// the plugin's default colors have this alpha, and the page's color pickers have none
const COLOR_ALPHA = 0x90;

/** The Interact Highlight plugin's settings, read as they stand each frame. */
export class InteractHighlightPlugin {
  private readonly enabled: HTMLInputElement;
  private readonly borderWidth: HTMLSelectElement;
  private readonly feather: HTMLSelectElement;
  private readonly npcs: () => HighlightSection;
  private readonly players: () => HighlightSection;
  private readonly objects: () => HighlightSection;
  private readonly items: () => HighlightSection;

  constructor(root: HTMLElement) {
    this.enabled = required<HTMLInputElement>(root, "[data-setting=plugin-interact-highlight]");
    this.borderWidth = required<HTMLSelectElement>(root, "[data-setting=highlight-border-width]");
    this.feather = required<HTMLSelectElement>(root, "[data-setting=highlight-feather]");
    this.npcs = sectionReader(root, "npc");
    this.players = sectionReader(root, "player");
    this.objects = sectionReader(root, "object");
    this.items = sectionReader(root, "item");
  }

  /** Returns the settings, or null when the plugin is off. */
  options(): InteractHighlightOptions | null {
    return isPluginOn(this.enabled)
      ? {
          npcs: this.npcs(),
          players: this.players(),
          objects: this.objects(),
          items: this.items(),
          borderWidth: Number(this.borderWidth.value),
          feather: Number(this.feather.value),
        }
      : null;
  }
}

function sectionReader(root: HTMLElement, name: string): () => HighlightSection {
  const field = (setting: string) => required<HTMLInputElement>(root, `[data-setting=highlight-${name}-${setting}]`);
  const [hover, interact, hoverColor, interactColor] = [
    field("hover"),
    field("interact"),
    field("hover-color"),
    field("interact-color"),
  ];
  return () => ({
    showHover: hover.checked,
    showInteract: interact.checked,
    hoverColor: parseColor(hoverColor.value),
    interactColor: parseColor(interactColor.value),
  });
}

/** Parses a color picker's "#rrggbb", with the plugin's default alpha. */
export function parseColor(hex: string): Rgba {
  const channel = (start: number) => Number.parseInt(hex.slice(start, start + 2), 16);
  return { r: channel(1), g: channel(3), b: channel(5), a: COLOR_ALPHA };
}
