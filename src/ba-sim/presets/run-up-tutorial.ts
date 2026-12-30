import { tile } from "../core/tile";
import { HEALER_SPAWN } from "../tiles";
import type { TimedTutorial } from "../utils/basics/timed-tutorials";
import { LOS_TIP } from "./tutorial-tips";

const SAFE_COLOR = "#3fd46b";

/** The attackers' run-up on wave 1. */
export const RUN_UP_TUTORIAL: TimedTutorial = {
  at: 5.4,
  slide: {
    title: "The run-up",
    body:
      "Never lure penance healers at the start of the wave. Stay within 3 tiles of the west cannon as you run up. " +
      "You can click on the west cannon ramp to start your pathing, then click to start moving north once you're far enough west.\n\n" +
      "The green tiles are safe. Don't move into the red highlighted zone.",
    tip: LOS_TIP,
    anchor: "left",
    los: HEALER_SPAWN,
    points: [
      { at: { kind: "tile", tile: tile(24, 30) }, color: SAFE_COLOR },
      { at: { kind: "tile", tile: tile(25, 30) }, color: SAFE_COLOR },
      { at: { kind: "tile", tile: tile(26, 30) }, color: SAFE_COLOR },
    ],
  },
};
