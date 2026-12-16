import type { Tile } from "../sim/tile";
import type { Frame, GameView } from "./view";

/** Holds the 2D and 3D views and shows one at a time. The 3D view loads the first time it is shown. */
export class ViewSwitch {
  hoveredTile: Tile | null = null;
  editorTiles: readonly Tile[] = [];
  private current: GameView;
  private threeD: Promise<GameView> | null = null;
  private wantsThreeD = false;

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

  async showThreeD(show: boolean): Promise<void> {
    this.wantsThreeD = show;
    if (show) {
      this.threeD ??= this.loadThreeD();
    }
    const next = show ? await this.threeD! : this.flat;
    // the toggle may have changed again while the 3D view loaded
    if (this.wantsThreeD === show) {
      this.current.setShown(false);
      next.setShown(true);
      this.current = next;
    }
  }

  render(frame: Omit<Frame, "hoveredTile" | "editorTiles">): void {
    this.current.render({ ...frame, hoveredTile: this.hoveredTile, editorTiles: this.editorTiles });
  }
}
