import type { EditorChannel, EditorMessage, FailureReport, TraceReport } from "../../scripts/editor-channel";
import type { ScriptLibrary } from "../../scripts/script-library";
import { waveSeconds } from "../../sim/wave/schedule";
import type { Tile } from "../../sim/tile";
import type { Timeline } from "../../timeline";
import type { TeamSelect } from "./team-select";

// the editor window, which opening it again from the same tab reuses
const EDITOR_WINDOW = "ba-sim-editor";
// a popup has no tabs or toolbars, though browsers always show its address
const EDITOR_FEATURES = "popup,width=960,height=800";

/** What the editor's messages act on in the game window. */
export interface EditorTargets {
  readonly library: ScriptLibrary;
  readonly team: TeamSelect;
  readonly timeline: Timeline;
  /** Returns the wave picked in the settings, which applies on restart. */
  readonly wave: () => number;
  /** Picks the wave in the settings. */
  readonly setWave: (wave: number) => void;
  /** Restarts the wave with the settings. */
  readonly restart: () => Promise<void>;
  /** Called after a script from the editor replaced one in the wave, e.g. to pause it. */
  readonly onApply: () => void;
  /** Outlines the tiles the editor points at. */
  readonly pointAt: (tiles: readonly Tile[]) => void;
}

/** The game window's end of the editor channel: it plays what the editor saves, and reports scripts' failures. */
export class EditorLink {
  // what the editor was last sent, null to send it again
  private sentRun: string | null = null;
  private sentTick: number | null = null;

  constructor(
    private readonly channel: EditorChannel,
    private readonly targets: EditorTargets,
  ) {
    channel.on((message) => this.receive(message));
  }

  private receive(message: EditorMessage): void {
    switch (message.type) {
      case "apply":
        void this.apply(message);
        break;
      case "hello":
        this.sendFailures();
        this.sentRun = null;
        this.sentTick = null;
        break;
      case "point-at-tiles":
        this.targets.pointAt(message.tiles);
        break;
    }
  }

  /** Opens the editor at the slot, or shows the slot in the editor this tab has open. */
  open(slot: number): void {
    const editor = window.open("", EDITOR_WINDOW, EDITOR_FEATURES);
    if (editor === null) {
      return;
    }
    if (editor.location.href === "about:blank") {
      editor.location.href = new URL(`editor.html?slot=${slot}&tab=${this.channel.tab}`, location.href).href;
    } else {
      this.channel.post({ type: "show-seat", slot });
      editor.focus();
    }
  }

  /** Sends the shown tick and where the scripts waited, when they change. Call it every frame. */
  update(): void {
    const { team, timeline } = this.targets;
    if (timeline.runVersion !== this.sentRun) {
      this.sentRun = timeline.runVersion;
      const traces = timeline.traces.flatMap(({ seat, trace }): TraceReport[] => {
        const scriptId = team.pickedId(seat);
        return scriptId === null ? [] : [{ seat, scriptId, trace }];
      });
      this.channel.post({ type: "line-traces", traces });
    }
    if (timeline.game.ticks !== this.sentTick) {
      this.sentTick = timeline.game.ticks;
      this.channel.post({ type: "shown-tick", tick: this.sentTick });
    }
  }

  /** Sends the errors that stopped the wave's scripts, e.g. after a restart. */
  sendFailures(): void {
    const { team, timeline } = this.targets;
    const failures = timeline.failures.flatMap(({ seat, failure }): FailureReport[] => {
      const scriptId = team.pickedId(seat);
      return scriptId === null ? [] : [{ ...failure, scriptId }];
    });
    this.channel.post({ type: "failures", failures });
  }

  private async apply(message: Extract<EditorMessage, { type: "apply" }>): Promise<void> {
    const { seat, id, source } = message;
    const { library, team, timeline, wave, setWave, restart, onApply } = this.targets;
    try {
      if (source !== null) {
        await library.accept(source);
      }
    } catch (error) {
      this.channel.post({
        type: "apply-failed",
        seat,
        message: error instanceof Error ? error.message : String(error),
      });
      return;
    }
    if (message.wave !== wave()) {
      setWave(message.wave);
    }
    team.choose(seat, id);
    // a wave or scroll order picked since the last restart, e.g. in the editor, takes a restart
    if (timeline.wave !== wave() || timeline.order !== team.team().scrollOrder) {
      await restart();
      this.channel.post({ type: "applied", seat, time: 0, restarted: true });
      return;
    }
    timeline.replaceScript(seat, team.team());
    onApply();
    this.channel.post({ type: "applied", seat, time: waveSeconds(timeline.game.ticks), restarted: false });
    this.sendFailures();
  }
}
