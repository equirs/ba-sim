import type { LoadedShare } from "../assets/load-progress";
import { required } from "./dom";

const MEGABYTE = 1e6;

/** Covers the view while the 3D view loads, with a bar and the download's size. */
export class LoadingScreen {
  private readonly bar: HTMLElement;
  private readonly detail: HTMLElement;
  private share = 0;
  private started = false;

  constructor(private readonly root: HTMLElement) {
    this.bar = required(root, "[role=progressbar]");
    this.detail = required(root, "[data-loading=detail]");
  }

  /** Starts showing progress. Call it once every file is requested, since the total is unknown until then. */
  start(): void {
    this.started = true;
  }

  update(loading: boolean, progress: () => LoadedShare): void {
    this.root.hidden = !loading;
    if (!loading || !this.started) {
      return;
    }
    const { share, bytes } = progress();
    // a few files are only requested once others load, which would move the bar back
    this.share = Math.max(this.share, share);
    const percent = Math.floor(this.share * 100);
    this.bar.style.setProperty("--share", String(this.share));
    this.bar.ariaValueNow = String(percent);
    this.detail.textContent =
      bytes === null ? `${percent} %` : `${megabytes(bytes.loaded)} / ${megabytes(bytes.total)} (${percent} %)`;
  }
}

function megabytes(bytes: number): string {
  return `${(bytes / MEGABYTE).toFixed(1)} MB`;
}
