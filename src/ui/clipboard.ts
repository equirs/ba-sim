// how long a button shows the result of its click
const RESULT_MS = 1500;

/** Shows the text on the button for a moment, e.g. "Copied". */
export function flashLabel(button: HTMLButtonElement, text: string): void {
  const label = button.textContent;
  button.textContent = text;
  setTimeout(() => (button.textContent = label), RESULT_MS);
}

/** Copies the text to the clipboard, and shows on the button whether it worked. */
export async function copyText(button: HTMLButtonElement, text: () => string): Promise<void> {
  try {
    await navigator.clipboard.writeText(text());
    flashLabel(button, "Copied");
  } catch (error) {
    // e.g. a page served over plain HTTP from another machine, which has no clipboard access
    console.error("Copying failed", error);
    flashLabel(button, "Copy failed");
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
