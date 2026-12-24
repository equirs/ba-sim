import { ROLES } from "../../sim/game";
import type { Seat } from "../../sim/player/scroll-order";
import type { Preset } from "../../sim/scripting/preset";
import type { TutorialSlide } from "../../sim/scripting/module/core/tutorials";
import { required } from "../dom";

/** A slide of a seat's script in a preset. */
export interface PresetSlide {
  readonly preset: Preset;
  readonly seat: Seat;
  readonly slide: TutorialSlide;
}

/** Field values by the `data-setting` name of the Conditions field each fills, e.g. "movements". */
export type ConditionFields = Readonly<Record<string, string>>;

/** Looks for a wave that shows the slide, asking before each try whether to go on. Resolves whether it found one. */
export type FindSlide = (
  slide: PresetSlide,
  conditions: ConditionFields,
  onTry: (tried: number) => boolean,
) => Promise<boolean>;

const MAX_TRIES = 300;

/** The form under a slide that looks for a wave to show it in, with the slide's conditions filled in. */
export class SlideSearch {
  private readonly fields: readonly (HTMLInputElement | HTMLSelectElement)[];
  private readonly conditions: HTMLDetailsElement;
  private readonly submit: HTMLButtonElement;
  private readonly status: HTMLElement;
  private picked: PresetSlide | null = null;
  // the search that runs, by number, or null
  private running: number | null = null;
  private searches = 0;

  constructor(
    private readonly form: HTMLFormElement,
    private readonly find: FindSlide,
    private readonly onFound: () => void,
  ) {
    this.fields = [...form.querySelectorAll<HTMLInputElement | HTMLSelectElement>("[name]")];
    this.conditions = required(form, "details");
    this.submit = required(form, "[type=submit]");
    this.status = required(form, "[role=status]");
    form.addEventListener("submit", (event) => {
      event.preventDefault();
      if (this.running === null) {
        void this.search();
      } else {
        this.cancel();
      }
    });
  }

  /** Shows the form for the slide, or hides it for null. */
  show(slide: PresetSlide | null): void {
    this.cancel();
    this.form.hidden = slide === null;
    this.picked = slide;
    const values = conditionFields(slide?.slide);
    this.fields.forEach((field) => (field.value = values[field.name] ?? ""));
    this.conditions.open = false;
  }

  /** Stops the search, if one runs. */
  cancel(): void {
    this.finish("");
  }

  private async search(): Promise<void> {
    const search = ++this.searches;
    this.running = search;
    this.submit.textContent = "Cancel";
    // stays blank when a restart from elsewhere ends the search
    let failure = "";
    const onTry = (tried: number) => {
      if (tried === MAX_TRIES) {
        failure = `None of ${MAX_TRIES} seeds showed this. Try other conditions.`;
      }
      const goesOn = this.running === search && tried < MAX_TRIES;
      if (goesOn) {
        this.status.textContent = `Trying seeds: ${tried + 1}`;
      }
      return goesOn;
    };
    const conditions = Object.fromEntries(this.fields.map(({ name, value }) => [name, value]));
    const found = await this.find(this.picked!, conditions, onTry).catch((error: unknown) => {
      console.error("The tutorial search failed", error);
      failure = "The search failed.";
      return false;
    });
    if (this.running !== search) {
      return;
    }
    this.finish(found ? "" : failure);
    if (found) {
      this.onFound();
    }
  }

  private finish(status: string): void {
    this.running = null;
    this.submit.textContent = "Show in sim";
    this.status.textContent = status;
  }
}

const ROAM = "healer-roam";

/** Returns the slide's conditions as the Conditions fields take them, blank for those it leaves open. */
export function conditionFields(slide?: TutorialSlide): ConditionFields {
  const { runnerMovements = "", healerLures = "", healerRoam = "random", calls = {} } = slide?.conditions ?? {};
  return {
    movements: runnerMovements,
    "healer-lures": healerLures,
    [ROAM]: healerRoam,
    ...Object.fromEntries(ROLES.map((role) => [`calls-${role}`, calls[role] ?? ""])),
  };
}
