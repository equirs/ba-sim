import type { Tile } from "../sim/tile";
import type { Frame, GameView } from "./view";

/** Holds the 2D and 3D views and shows one at a time. The 3D view loads the first time it is shown. */
export class ViewSwitch {
  hoveredTile: Tile | null = null;
  editorTiles: readonly Tile[] = [];
  private current: GameView;
  private threeD: Promise<GameView> | null = null;
  private wantsThreeD = false;
  private threeDPending = false;

  constructor(
    private readonly flat: GameView,
    private readonly loadThreeD: () => Promise<GameView>,
  ) {
    this.current = flat;
  }

  get active(): GameView {
    return this.current;
  }

  get threeDShown(): boolean {
    return this.current !== this.flat;
  }

  /** Whether the 3D view is due to show once it loads. */
  get loadingThreeD(): boolean {
    return this.wantsThreeD && this.threeDPending;
  }

  async showThreeD(show: boolean): Promise<void> {
    this.wantsThreeD = show;
    if (show) {
      this.threeD ??= this.startLoading();
    }
    const next = show ? await this.threeD! : this.flat;
    // the toggle may have changed again while the 3D view loaded
    if (this.wantsThreeD === show) {
      this.current.setShown(false);
      next.setShown(true);
      this.current = next;
    }
  }

  private startLoading(): Promise<GameView> {
    this.threeDPending = true;
    return this.loadThreeD().finally(() => {
      this.threeDPending = false;
    });
  }

  render(frame: Omit<Frame, "hoveredTile" | "editorTiles">): void {
    this.current.render({ ...frame, hoveredTile: this.hoveredTile, editorTiles: this.editorTiles });
  }
}
