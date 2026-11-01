import type { ScriptLibrary, UserScript } from "../scripts/script-library";
import type { ScriptInfo } from "../sim/scripting/script-info";
import { SCRIPTS } from "../strategies/catalog";
import { builtInSource } from "../strategies/sources";
import { required } from "./dom";
import type { SourceViewer } from "./source-viewer";

/** The Scripts view's script lists, and adding scripts from a file or pasted source. */
export class ScriptsView {
  private readonly list: HTMLElement;
  private readonly empty: HTMLElement;
  private readonly source: HTMLTextAreaElement;
  private readonly status: HTMLElement;

  constructor(
    root: HTMLElement,
    private readonly library: ScriptLibrary,
    private readonly viewer: SourceViewer,
  ) {
    this.list = required(root, "[data-scripts=list]");
    this.empty = required(root, "[data-scripts=empty]");
    this.source = required<HTMLTextAreaElement>(root, "[data-scripts=source]");
    this.status = required(root, "[data-scripts=status]");
    required(root, "[data-scripts=built-in]").append(...SCRIPTS.map((info) => this.builtInItem(info)));
    const file = required<HTMLInputElement>(root, "[data-scripts=file]");
    file.addEventListener("change", () => {
      const picked = file.files?.[0];
      file.value = "";
      if (picked !== undefined) {
        void picked.text().then((text) => this.add(text));
      }
    });
    required(root, "[data-scripts=add]").addEventListener("click", () => {
      void this.add(this.source.value).then((added) => {
        if (added) {
          this.source.value = "";
        }
      });
    });
    library.onChange(() => this.render());
    this.render();
  }

  private async add(source: string): Promise<boolean> {
    try {
      const info = await this.library.add(source);
      this.status.textContent = `Added ${info.name}. Pick it for a seat under Team, then restart the wave.`;
      return true;
    } catch (error) {
      this.status.textContent = error instanceof Error ? error.message : String(error);
      return false;
    }
  }

  private render(): void {
    this.list.replaceChildren(...this.library.user.map((script) => this.userItem(script)));
    this.empty.hidden = this.library.user.length > 0;
  }

  private builtInItem(info: ScriptInfo): HTMLElement {
    const view = button("View", () => {
      void builtInSource(info.id).then((source) =>
        this.viewer.show(`${info.name} · ${source.file}`, source.text, source.start),
      );
    });
    return item(info.name, describe(info), view);
  }

  private userItem(script: UserScript): HTMLElement {
    const name = script.info?.name ?? "Didn't load";
    const view = button("View", () => this.viewer.show(name, script.source));
    const remove = button("Remove", () => this.library.remove(script));
    return item(name, script.info === null ? script.error : describe(script.info), view, remove);
  }
}

function describe(info: ScriptInfo): string {
  return `${info.role}, waves ${info.waves.join(", ")} · ${info.id}`;
}

// script text comes from script authors, so it only ever goes in as text
function item(title: string, details: string | null, ...buttons: HTMLButtonElement[]): HTMLElement {
  const element = document.createElement("li");
  element.className = "scripts__item";
  const name = document.createElement("span");
  name.className = "scripts__name";
  name.textContent = title;
  const actions = document.createElement("span");
  actions.className = "scripts__buttons";
  actions.append(...buttons);
  const note = document.createElement("span");
  note.className = "panel__note";
  note.textContent = details;
  element.append(name, actions, note);
  return element;
}

function button(text: string, onClick: () => void): HTMLButtonElement {
  const element = document.createElement("button");
  element.type = "button";
  element.className = "button";
  element.textContent = text;
  element.addEventListener("click", onClick);
  return element;
}
