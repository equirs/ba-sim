// how long a button shows the result of its click
const RESULT_MS = 1500;

/** What a copy button shows once a copy worked or failed. */
interface CopyResults {
  readonly copied: string;
  readonly failed: string;
}

const WORDS: CopyResults = { copied: "Copied", failed: "Copy failed" };
/** The results for a button too small for words. */
export const COPY_MARKS: CopyResults = { copied: "✓", failed: "✕" };

// the labels of the buttons showing a result, and the timers that put them back
const flashing = new WeakMap<HTMLButtonElement, { readonly label: Node[]; readonly timer: number }>();

/** Shows the text on the button for a moment in place of its label or icon, e.g. "Copied". */
export function flashLabel(button: HTMLButtonElement, text: string): void {
  const shown = flashing.get(button);
  window.clearTimeout(shown?.timer);
  const label = shown?.label ?? [...button.childNodes];
  button.replaceChildren(text);
  const timer = window.setTimeout(() => {
    button.replaceChildren(...label);
    flashing.delete(button);
  }, RESULT_MS);
  flashing.set(button, { label, timer });
}

/** Copies the text to the clipboard, and shows on the button whether it worked. */
export async function copyText(button: HTMLButtonElement, text: () => string, results = WORDS): Promise<void> {
  try {
    await navigator.clipboard.writeText(text());
    flashLabel(button, results.copied);
  } catch (error) {
    // e.g. a page served over plain HTTP from another machine, which has no clipboard access
    console.error("Copying failed", error);
    flashLabel(button, results.failed);
  }
}

/** Returns the clipboard's text, or asks for it to be pasted where the browser won't share the clipboard. */
export async function pastedText(ask: string): Promise<string | null> {
  try {
    return await navigator.clipboard.readText();
  } catch {
    return window.prompt(ask);
  }
}
