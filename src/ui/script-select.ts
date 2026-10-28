import { STRATEGIES, type Strategy } from "../strategies/catalog";
import { required } from "./dom";

/** Binds the script picker, which keeps the wave picker on the script's wave. */
export function bindScriptSelect(root: HTMLElement): () => Strategy | null {
  const scripts = required<HTMLSelectElement>(root, "[data-setting=script]");
  const wave = required<HTMLSelectElement>(root, "[data-setting=wave]");
  scripts.append(
    ...STRATEGIES.map((strategy, index) => {
      const option = document.createElement("option");
      option.value = String(index);
      option.textContent = `Wave ${strategy.wave}: ${strategy.name}`;
      return option;
    }),
  );
  const selected = () => (scripts.value === "" ? null : STRATEGIES[Number(scripts.value)]!);
  scripts.addEventListener("change", () => {
    const strategy = selected();
    if (strategy !== null) {
      wave.value = String(strategy.wave);
    }
  });
  wave.addEventListener("change", () => {
    if (selected()?.wave !== Number(wave.value)) {
      scripts.value = "";
    }
  });
  return selected;
}
