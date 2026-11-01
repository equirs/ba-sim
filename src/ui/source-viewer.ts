import { required } from "./dom";

/** A dialog that shows a script's source, read-only. */
export class SourceViewer {
  private readonly title: HTMLElement;
  private readonly code: HTMLElement;

  constructor(private readonly dialog: HTMLDialogElement) {
    this.title = required(dialog, "[data-source=title]");
    this.code = required(dialog, "[data-source=code]");
    required(dialog, "[data-source=close]").addEventListener("click", () => dialog.close());
    // the dialog's content fills it, so only backdrop clicks target the dialog itself
    dialog.addEventListener("click", (event) => {
      if (event.target === dialog) {
        dialog.close();
      }
    });
  }

  /** Shows the source scrolled to its declaration. */
  show(title: string, text: string, start = 0): void {
    // script text comes from script authors, so it only ever goes in as text
    this.title.textContent = title;
    const declaration = document.createElement("span");
    this.code.replaceChildren(text.slice(0, start), declaration, text.slice(start));
    this.dialog.showModal();
    declaration.scrollIntoView({ block: "start" });
  }
}
