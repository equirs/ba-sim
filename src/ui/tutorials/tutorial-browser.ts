import type { Seat } from "../../sim/player/scroll-order";
import type { Preset } from "../../scripting/preset";
import type { TutorialSlide } from "../../ba-sim/core/tutorials";
import { option, required } from "../dom";
import { Glossary } from "./glossary";
import { slideElements, tipElements } from "./slide-text";
import { SlideSearch, type FindSlide } from "./slide-search";
import { presetSeats, tutorialIndex, type StratTutorials } from "./tutorial-index";

export interface BrowserSources {
  readonly presets: readonly Preset[];
  /** Returns the seat to open on. */
  readonly seat: () => Seat;
  /** Runs as the browser opens, e.g. to pause the wave. */
  readonly onOpen: () => void;
  /** Looks for a wave that shows the slide and switches to it. Resolves whether there was one. */
  readonly find: FindSlide;
}

/** The window over the game view that lists the glossary and each seat's tutorials, and shows the picked page. */
export class TutorialBrowser {
  private readonly role: HTMLSelectElement;
  private readonly nav: HTMLElement;
  private readonly list: HTMLElement;
  private readonly glossary: Glossary;
  private readonly slide: HTMLElement;
  private readonly search: SlideSearch;

  constructor(
    private readonly root: HTMLElement,
    openButton: HTMLButtonElement,
    private readonly sources: BrowserSources,
  ) {
    this.role = required(root, "[data-tutorials=role]");
    this.nav = required(root, "[data-tutorials=nav]");
    this.list = required(root, "[data-tutorials=list]");
    this.glossary = new Glossary(required(root, "[data-tutorials=glossary]"));
    this.slide = required(root, "[data-tutorials=slide]");
    this.search = new SlideSearch(required(root, "[data-tutorials=search]"), sources.find, () => this.close());
    this.role.append(...presetSeats(sources.presets).map((seat) => option(seat, capitalized(seat))));
    this.role.addEventListener("change", () => this.showIndex());
    const glossaryLink = required<HTMLButtonElement>(root, "[data-tutorials=open-glossary]");
    glossaryLink.addEventListener("click", () => this.showGlossary(glossaryLink));
    openButton.addEventListener("click", () => this.open());
    required(root, "[data-tutorials=close]").addEventListener("click", () => this.close());
    root.addEventListener("keydown", (event) => {
      if (event.key === "Escape") {
        this.close();
      }
    });
  }

  private open(): void {
    this.sources.onOpen();
    this.role.value = this.sources.seat();
    this.root.hidden = false;
    this.showIndex();
    this.role.focus();
  }

  private close(): void {
    this.search.cancel();
    this.root.hidden = true;
  }

  // lists the role's tutorials and shows the first
  private showIndex(): void {
    const strats = tutorialIndex(this.sources.presets, this.role.value as Seat);
    this.list.replaceChildren(...strats.flatMap((strat, i) => this.stratElements(strat, strats[i - 1]?.preset.wave)));
    const first = this.list.querySelector("button");
    if (first === null) {
      this.markCurrent(null);
      this.glossary.hide();
      this.slide.replaceChildren("No tutorials for this role yet.");
      this.search.show(null);
    } else {
      first.click();
    }
  }

  // the strat's name and slides, under a heading if it's the wave's first
  private stratElements({ preset, slides }: StratTutorials, waveBefore: number | undefined): HTMLElement[] {
    return [
      ...(preset.wave === waveBefore ? [] : [heading("h2", `Wave ${preset.wave}`)]),
      heading("h3", preset.name),
      ...slides.map((slide) => this.slideButton(preset, slide)),
    ];
  }

  private slideButton(preset: Preset, slide: TutorialSlide): HTMLButtonElement {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "tutorials__link";
    button.textContent = slide.title;
    button.addEventListener("click", () => {
      this.markCurrent(button);
      this.glossary.hide();
      this.slide.replaceChildren(...slideElements(slide), ...tipElements(slide));
      this.search.show({ preset, seat: this.role.value as Seat, slide });
    });
    return button;
  }

  private showGlossary(link: HTMLButtonElement): void {
    this.markCurrent(link);
    this.slide.replaceChildren();
    this.search.show(null);
    this.glossary.show();
  }

  // highlights the open page's link
  private markCurrent(link: HTMLButtonElement | null): void {
    this.nav.querySelector("[aria-current]")?.removeAttribute("aria-current");
    link?.setAttribute("aria-current", "true");
  }
}

function heading(level: "h2" | "h3", text: string): HTMLElement {
  const element = document.createElement(level);
  element.textContent = text;
  return element;
}

function capitalized(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}
