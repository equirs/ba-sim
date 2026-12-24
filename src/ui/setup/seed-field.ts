import { required } from "../dom";

/** Returns the typed seed. A blank field rolls a new one, shown in its placeholder so the wave can be replayed. */
export function readSeed(input: HTMLInputElement): number {
  const typed = parseSeed(input.value);
  if (typed !== null) {
    return typed;
  }
  const seed = Date.now();
  showLastSeed(input, seed);
  return seed;
}

/** Shows the seed as the last one played, which the reuse button types in. */
export function showLastSeed(input: HTMLInputElement, seed: number): void {
  input.placeholder = `random (last ${seed})`;
  input.dataset.lastSeed = String(seed);
}

/** Binds the button that types in the last seed. Returns a sync that enables it once there is one. */
export function bindSeedReuse(root: HTMLElement): () => void {
  const input = required<HTMLInputElement>(root, "[data-setting=seed]");
  const button = required<HTMLButtonElement>(root, "[data-seed=reuse]");
  button.addEventListener("click", () => {
    input.value = input.dataset.lastSeed ?? "";
    input.dispatchEvent(new Event("change", { bubbles: true }));
  });
  return () => {
    button.disabled = input.dataset.lastSeed === undefined;
    button.title = button.disabled ? "Use last seed" : `Use last seed (${input.dataset.lastSeed})`;
  };
}

/** Parses a typed seed, or returns null for a blank or invalid one. */
export function parseSeed(text: string): number | null {
  const seed = Number(text.trim());
  return text.trim() !== "" && Number.isSafeInteger(seed) ? seed : null;
}
