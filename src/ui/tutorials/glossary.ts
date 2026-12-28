import { required } from "../dom";

/** The glossary page, whose search field hides the terms that don't match. */
export class Glossary {
  private readonly search: HTMLInputElement;

  constructor(private readonly root: HTMLElement) {
    this.search = required(root, "[data-glossary=search]");
    this.search.addEventListener("input", () => this.filter());
  }

  show(): void {
    this.root.hidden = false;
    this.search.value = "";
    this.filter();
    this.search.focus();
  }

  hide(): void {
    this.root.hidden = true;
  }

  private filter(): void {
    let found = false;
    for (const section of this.root.querySelectorAll<HTMLElement>("section")) {
      const entries = [...section.querySelectorAll<HTMLElement>("dl > div")];
      entries.forEach((entry) => (entry.hidden = !matchesSearch(entry.textContent, this.search.value)));
      section.hidden = entries.every(({ hidden }) => hidden);
      found ||= !section.hidden;
    }
    required(this.root, "[data-glossary=empty]").hidden = found;
  }
}

/** Returns whether a word in the text starts with the search, so "rp" finds "rp me" but not "warp". */
export function matchesSearch(text: string, search: string): boolean {
  // no word split, since a search can include brackets (e.g. "2(21)")
  const words = text.toLowerCase();
  const wanted = search.trim().toLowerCase();
  for (let at = words.indexOf(wanted); at !== -1; at = words.indexOf(wanted, at + 1)) {
    if (at === 0 || !/[a-z0-9]/.test(words[at - 1]!)) {
      return true;
    }
  }
  return false;
}
