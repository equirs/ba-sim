import type * as monaco from "monaco-editor";
import type { ScriptLibrary, UserScript } from "../script-library/script-library";
import { fittingScripts, seatScripts } from "../script-library/team-picks";
import type { ScriptInfo } from "../scripting/script-info";
import { seatLabel, seatsOf, type ScrollOrder, type Seat } from "../sim/player/scroll-order";
import { option, optionGroup, required } from "../ui/dom";
import { IDLE, scriptOptions } from "../ui/setup/script-options";
import type { Monaco } from "./monaco-setup";
import type { SavedTeam, TeamSource } from "./saved-team";
import type { ScriptModel, ScriptModels } from "./script-models";

const WAVES = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
// the script picker's values for your scripts that didn't load, by their place in your scripts
const BROKEN = "didnt-load:";

/** Monaco, its editor, and the scripts' models. */
export interface EditorParts {
  readonly monaco: Monaco;
  readonly editor: monaco.editor.IStandaloneCodeEditor;
  readonly models: ScriptModels;
}

/** The selected seat and wave, the scroll order, and the picked script, with its model once loaded. */
export interface Selection {
  readonly seat: Seat;
  readonly wave: number;
  readonly order: ScrollOrder;
  /** Null for idle, or for your script that didn't load. */
  readonly info: ScriptInfo | null;
  /** Your saved script, including one that didn't load. */
  readonly yours: UserScript | null;
  readonly shown: ScriptModel | null;
}

/**
 * The editor page's wave, seat and script pickers, and the picked script in the editor. The wave applies to the game
 * window too. A script picked here waits for a save before it becomes the seat's pick.
 */
export class ScriptEditor {
  private readonly wave: HTMLSelectElement;
  private readonly seat: HTMLSelectElement;
  private readonly script: HTMLSelectElement;
  private readonly status: HTMLElement;
  private readonly renameButton: HTMLButtonElement;
  private readonly deleteButton: HTMLButtonElement;
  private readonly code: HTMLElement;
  private readonly empty: HTMLElement;
  private team: SavedTeam;
  /** Scripts picked here but not saved yet, by seat. */
  private readonly unsavedPicks = new Map<Seat, string>();
  private shown: ScriptModel | null = null;
  /** Counts the scripts shown, so a slow load can't replace a later pick. */
  private requests = 0;
  private readonly shownListeners: (() => void)[] = [];

  constructor(
    root: HTMLElement,
    private readonly parts: EditorParts,
    private readonly library: ScriptLibrary,
    private readonly source: TeamSource,
  ) {
    this.wave = required<HTMLSelectElement>(root, "[data-editor=wave]");
    this.seat = required<HTMLSelectElement>(root, "[data-editor=seat]");
    this.script = required<HTMLSelectElement>(root, "[data-editor=script]");
    this.status = required(root, "[data-editor=status]");
    this.renameButton = required<HTMLButtonElement>(root, "[data-editor=rename]");
    this.deleteButton = required<HTMLButtonElement>(root, "[data-editor=delete]");
    this.code = required(root, "[data-editor=code]");
    this.empty = required(root, "[data-editor=empty]");
    this.team = source.load();
    this.wave.append(...WAVES.map((wave) => option(String(wave), String(wave))));
    this.wave.addEventListener("change", () => this.setWave(Number(this.wave.value)));
    this.seat.addEventListener("change", () => this.showSeat());
    this.script.addEventListener("change", () => this.pickUnsaved(this.script.value));
    parts.editor.onDidChangeModelContent(() => this.showStatus());
    this.listSeats(String(this.team.slot));
  }

  get selection(): Selection {
    const { value } = this.script;
    const yours = value.startsWith(BROKEN) ? this.library.user[Number(value.slice(BROKEN.length))] : undefined;
    const info = this.library.byId(value) ?? null;
    const { shown } = this;
    return {
      seat: this.selectedSeat,
      wave: this.team.wave,
      order: this.team.order,
      info,
      yours: yours ?? (info === null ? null : (this.library.userScript(info) ?? null)),
      shown: shown !== null && (shown.id === value || (shown.id === null && shown.yours === yours)) ? shown : null,
    };
  }

  /** Reads the team again, e.g. after the game window saved changes, keeping the seat and the unsaved picks. */
  refresh(): void {
    const old = this.team;
    this.team = this.source.load();
    // a seat picked in the game window drops the pick waiting here
    for (const seat of this.unsavedPicks.keys()) {
      if (old.picks[seat] !== this.team.picks[seat]) {
        this.unsavedPicks.delete(seat);
      }
    }
    this.listSeats(this.seat.value);
  }

  /** Picks the wave here and in the game window. */
  setWave(wave: number): void {
    this.source.saveWave(wave);
    this.refresh();
  }

  showSlot(slot: number): void {
    this.seat.value = String(slot);
    this.showSeat();
  }

  /** Shows the script with the id for the selected seat, until a save makes it the seat's pick. */
  pickUnsaved(id: string): void {
    this.unsavedPicks.set(this.selectedSeat, id);
    this.showSeat();
  }

  /** Clears the seat's unsaved pick, once it is saved. */
  savedPick(seat: Seat): void {
    this.unsavedPicks.delete(seat);
  }

  /** Calls the listener after a script is shown, including the same script for another seat. */
  onShow(listener: () => void): void {
    this.shownListeners.push(listener);
  }

  /** Returns whether the script's role and format fit the selected seat, on any wave. */
  fitsSeat(info: ScriptInfo): boolean {
    return seatScripts([info], this.selectedSeat, this.team.order).length > 0;
  }

  get selectedSeat(): Seat {
    return seatsOf(this.team.order)[Number(this.seat.value) - 1]!;
  }

  private listSeats(slot: string): void {
    const { order, wave } = this.team;
    this.wave.value = String(wave);
    this.seat.replaceChildren(...seatsOf(order).map((seat, i) => option(String(i + 1), seatLabel(order, seat))));
    this.seat.value = slot;
    this.showSeat();
  }

  // lists the scripts that fit the seat, wave and format, with its unsaved pick or the pick the game window plays selected
  private showSeat(): void {
    const seat = this.selectedSeat;
    const { wave, order, picks } = this.team;
    const scripts = fittingScripts(this.library.all(), seat, wave, order);
    const saved = scripts.find((info) => info.id === picks[seat])?.id ?? IDLE;
    const broken = this.library.user.flatMap((script, i) =>
      script.info === null ? [option(`${BROKEN}${i}`, `${script.error!.slice(0, 60)}`)] : [],
    );
    this.script.replaceChildren(...scriptOptions(scripts), optionGroup("Didn't load", broken));
    this.script.value = this.unsavedPicks.get(seat) ?? saved;
    // an unsaved pick of a script that isn't listed, e.g. one deleted since or for another wave or format
    if (this.script.selectedIndex < 0) {
      this.script.value = saved;
    }
    void this.showScript();
  }

  private async showScript(): Promise<void> {
    const { models } = this.parts;
    const { info, yours } = this.selection;
    const request = ++this.requests;
    this.code.hidden = info === null && yours === null;
    this.empty.hidden = !this.code.hidden;
    if (info === null && yours === null) {
      this.show(null);
      return;
    }
    const shown = info === null ? models.getBroken(yours!) : await models.get(info);
    if (request !== this.requests) {
      return;
    }
    // e.g. after a refresh, which keeps the cursor where it is
    if (this.shown === shown && this.parts.editor.getModel() === shown.model) {
      this.showStatus();
      this.shownListeners.forEach((listener) => listener());
      return;
    }
    this.show(shown);
  }

  private show(shown: ScriptModel | null): void {
    this.shown = shown;
    this.parts.editor.setModel(shown?.model ?? null);
    this.showStatus();
    this.shownListeners.forEach((listener) => listener());
  }

  private showStatus(): void {
    const { shown } = this;
    const { yours } = this.selection;
    this.deleteButton.disabled = yours === null;
    this.renameButton.disabled = yours?.info == null;
    const unsaved = shown !== null && this.parts.models.isUnsaved(shown);
    if (shown?.builtIn != null) {
      this.status.textContent = unsaved
        ? "Unsaved copy of a built-in script"
        : "Built-in: edit to create new working copy";
    } else if (shown?.id === null) {
      this.status.textContent = `Didn't load: ${shown.yours!.error}`;
    } else {
      this.status.textContent = unsaved ? "Unsaved changes" : "";
    }
  }
}
