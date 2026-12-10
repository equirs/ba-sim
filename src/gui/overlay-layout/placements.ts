import type { Point } from "../../render/camera";
import type { OriginX, OriginY } from "./anchors";
import type { SnapCorner, SnapPosition } from "./snap-corner";

const KEY = "ba-sim.overlay-placements";

/** Where the player put an overlay: in another snap corner, or at a point counted from its origins. */
export interface Placement {
  readonly position?: SnapPosition;
  readonly location?: Point & { readonly originX: OriginX; readonly originY: OriginY };
}

interface Saved {
  readonly overlays?: Record<string, Placement>;
  readonly corners?: Partial<Record<SnapPosition, Point>>;
}

/** Returns the saved overlay placements, and moves the corners to their saved anchors. */
export function loadPlacements(storage: Storage | null, corners: readonly SnapCorner[]): Map<string, Placement> {
  let saved: Saved = {};
  try {
    saved = JSON.parse(storage?.getItem(KEY) ?? "{}") as Saved;
  } catch {
    // a broken entry starts over
  }
  corners.forEach((corner) => {
    const anchor = saved.corners?.[corner.position];
    if (anchor !== undefined) {
      corner.anchor = anchor;
    }
  });
  return new Map(Object.entries(saved.overlays ?? {}));
}

/** Saves the overlay placements and the moved corners' anchors. */
export function savePlacements(
  storage: Storage | null,
  placements: ReadonlyMap<string, Placement>,
  corners: readonly SnapCorner[],
): void {
  const moved = corners.filter((corner) => corner.moved).map((corner) => [corner.position, corner.anchor]);
  const saved: Saved = { overlays: Object.fromEntries(placements), corners: Object.fromEntries(moved) };
  storage?.setItem(KEY, JSON.stringify(saved));
}
