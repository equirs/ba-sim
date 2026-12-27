import type { GameOptions } from "../sim/game-options";
import type { WaveRun } from "../scripting/run/wave-run";
import type { TeamSpec } from "../script-library/team-spec";
import type { WaveReply, WaveRequest } from "./wave-messages";

interface Pending {
  readonly id: number;
  readonly resolve: (run: WaveRun | null) => void;
  readonly reject: (error: Error) => void;
  readonly onProgress: (tick: number) => void;
}

/** Plays waves out in a worker, one at a time, so the page keeps drawing while the scripts run. */
export class WaveRunner {
  private worker: Worker | null = null;
  private pending: Pending | null = null;
  private requests = 0;

  /**
   * Plays the wave out with the team's scripts, reporting the tick reached. Resolves null once a newer run replaces
   * it, which stops this one's scripts, even a hung one. Rejects if the worker fails, e.g. a script doesn't load.
   */
  run(options: GameOptions, team: TeamSpec, onProgress: (tick: number) => void): Promise<WaveRun | null> {
    this.cancel();
    const worker = (this.worker ??= this.spawn());
    const id = ++this.requests;
    return new Promise((resolve, reject) => {
      this.pending = { id, resolve, reject, onProgress };
      const request: WaveRequest = { id, options, team };
      worker.postMessage(request);
    });
  }

  /** Stops the pending run, if any, which then resolves null. */
  cancel(): void {
    if (this.pending === null) {
      return;
    }
    this.settle()!.resolve(null);
    this.worker?.terminate();
    this.worker = null;
  }

  private spawn(): Worker {
    const worker = new Worker(new URL("./wave-worker.ts", import.meta.url), { type: "module" });
    worker.onmessage = ({ data }: MessageEvent<WaveReply>) => this.receive(data);
    worker.onerror = (event) => {
      event.preventDefault();
      this.settle()?.reject(new Error(event.message || "The wave worker failed"));
      this.worker?.terminate();
      this.worker = null;
    };
    return worker;
  }

  private receive(reply: WaveReply): void {
    if (this.pending?.id !== reply.id) {
      return;
    }
    if (reply.type === "progress") {
      this.pending.onProgress(reply.tick);
    } else if (reply.type === "done") {
      this.settle()!.resolve(reply.run);
    } else {
      this.settle()!.reject(new Error(reply.message));
    }
  }

  // ends the pending run, returning it
  private settle(): Pending | null {
    const pending = this.pending;
    this.pending = null;
    return pending;
  }
}
