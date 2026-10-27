import type { GroundItem } from "../ground-items";
import type { Rng } from "../rng";
import type { Tile } from "../tile";

export const CYCLE_LENGTH = 10;

export type RunnerSpeech = "Chomp, chomp." | "Blughhhh." | "Raaa!" | "Urghhh!";
export type Direction = "south" | "west" | "east";

const FORCED: Record<string, Direction> = { s: "south", w: "west", e: "east" };

export class Runner {
  /** The tick of the runner's 10-tick cycle, from 1. A runner spawns on cycle tick 1. */
  cycleTick = 1;
  /**
   * Free movements since the runner last targeted food, counted 1 to 3 and then around again. It picks the cycle
   * tick the runner targets on.
   */
  movementCount = 0;
  target: GroundItem | null = null;
  destination: Tile;
  /** Cycle starts and middles left before a runner that ate bad food targets again. */
  blughCooldown = 0;
  ticksStandingStill = 0;
  dying = false;
  diedThisTick = false;
  /** Ticks until the runner leaves the arena, once it has died or reached the cave. */
  despawnIn: number | null = null;
  previousPosition: Tile;
  speech: { readonly text: RunnerSpeech; readonly tick: number } | null = null;
  private movementsRolled = 0;

  constructor(
    /** The spawn order, which also orders runners' actions within a tick. */
    readonly id: number,
    public position: Tile,
    /** How close food must be for the runner to start targeting, 4 or 5 tiles by defender level. */
    readonly sniffDistance: number,
    /** Free movement directions to use before rolling, as "s", "w" and "e" letters. */
    private readonly forcedMovements = "",
  ) {
    this.destination = position;
    this.previousPosition = position;
  }

  /** Returns the next free movement direction: forced if set, else south 4/6, west 1/6, east 1/6. */
  rollDirection(rng: Rng): Direction {
    const forced = FORCED[this.forcedMovements.charAt(this.movementsRolled++)];
    if (forced !== undefined) {
      return forced;
    }
    const roll = rng.nextInt(6);
    if (roll < 4) {
      return "south";
    }
    return roll === 4 ? "west" : "east";
  }

  say(text: RunnerSpeech, tick: number): void {
    this.speech = { text, tick };
  }
}
