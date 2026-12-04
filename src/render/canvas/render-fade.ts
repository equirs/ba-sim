import type { Player } from "../../sim/player/player";
import { inRenderDistance } from "../../sim/player/render-distance";
import type { Tile } from "../../sim/tile";
import type { DisplayOptions } from "../view";

// the opacity of an actor the viewer's client wouldn't draw, which the sim can still show
const OUT_OF_RENDER_OPACITY = 0.5;

/** The display options for actors beyond the viewer's render distance. */
export type RenderRangeOptions = Pick<DisplayOptions, "showOutOfRender" | "fadeOutOfRender">;

/** An actor's opacity by its true tile, 0 for one the view doesn't draw. */
export type ActorOpacity = (at: Tile) => number;

/** Returns the opacity of actors for the viewer: hidden or faded beyond their render distance, as the options ask. */
export function actorOpacity(viewer: Player, { showOutOfRender, fadeOutOfRender }: RenderRangeOptions): ActorOpacity {
  return (at) => {
    if (inRenderDistance(viewer.position, at)) {
      return 1;
    }
    if (!showOutOfRender) {
      return 0;
    }
    return fadeOutOfRender ? OUT_OF_RENDER_OPACITY : 1;
  };
}

/** Returns the overhead anchors without those of actors beyond the viewer's render distance, unless those show. */
export function shownAnchors<Actor extends { readonly position: Tile }, Anchor>(
  anchors: ReadonlyMap<Actor, Anchor>,
  viewer: Player,
  options: RenderRangeOptions,
): ReadonlyMap<Actor, Anchor> {
  const opacity = actorOpacity(viewer, options);
  return new Map([...anchors].filter(([actor]) => opacity(actor.position) > 0));
}
