import type { CanvasRenderer } from "../render/canvas-renderer";
import type { Session } from "../session";
import type { GameOptions } from "../sim/game";
import { required } from "./dom";

/** Reads the wave and hammer settings, which apply on restart, and the food quality overlay, which applies at once. */
export function bindSettings(root: HTMLElement, session: Session, renderer: CanvasRenderer): void {
  const wave = required<HTMLSelectElement>(root, "[data-setting=wave]");
  const hammer = required<HTMLInputElement>(root, "[data-setting=hammer]");
  const quality = required<HTMLInputElement>(root, "[data-setting=quality]");

  quality.addEventListener("change", () => {
    renderer.showFoodQuality = quality.checked;
  });
  required(root, "[data-setting=restart]").addEventListener("click", () => {
    session.restart(readOptions(wave, hammer));
  });
  renderer.showFoodQuality = quality.checked;
}

export function readOptions(wave: HTMLSelectElement, hammer: HTMLInputElement): GameOptions {
  return { wave: Number(wave.value), seed: Date.now(), hammerEquipped: hammer.checked };
}
