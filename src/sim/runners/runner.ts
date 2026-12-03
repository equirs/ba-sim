import { Stun } from "../cannon/stun";
import type { GroundItem } from "../ground-items";
import type { Hit, HitCause } from "../hits";
import type { Rng } from "../rng";
import type { Tile } from "../tile";

export const CYCLE_LENGTH = 10;
const RUNNER_HITPOINTS = 5;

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
  /** Whether it dies from eating beside a charged trap, which spends a charge when it leaves. Egg kills don't. */
  trapKill = false;
  /** Whether a death already counted toward the wave's kills, which a zombie from a blue egg keeps. */
  deathCounted = false;
  readonly stun = new Stun();
  hitpoints = RUNNER_HITPOINTS;
  readonly maxHitpoints = RUNNER_HITPOINTS;
  /** The eggs' hits, for hitsplats. */
  readonly hits: Hit[] = [];
  spawnedOn = 0;
  diedOn: number | null = null;
  /** The tick its death animation starts, which logs put 2 ticks before it despawns. */
  animatesOn: number | null = null;
  diedThisTick = false;
  /** Ticks until the runner leaves the arena, once it has died or reached the cave. */
  despawnIn: number | null = null;
  previousPosition: Tile;
  speech: { readonly text: RunnerSpeech; readonly tick: number } | null = null;
  /** The last tick the runner searched for food, which needs a player within render distance. */
  searchedOn: number | null = null;
  /** Whether the runner used up its forced movements and rolled one. */
  rolledFreely = false;
  /** The direction of each free movement so far, as anyone watching would have seen. */
  readonly freeMovements: Direction[] = [];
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

  /** Picks the next free movement direction: forced if set, else south 4/6, west 1/6, east 1/6. */
  rollDirection(rng: Rng): Direction {
    const direction = FORCED[this.forcedMovements.charAt(this.movementsRolled++)] ?? this.roll(rng);
    this.freeMovements.push(direction);
    return direction;
  }

  private roll(rng: Rng): Direction {
    this.rolledFreely = true;
    const roll = rng.nextInt(6);
    if (roll < 4) {
      return "south";
    }
    return roll === 4 ? "west" : "east";
  }

  /** Takes an egg's hit, which starts the same death as the trap's at 0 hitpoints. */
  takeHit(amount: number, tick: number, cause: HitCause): void {
    if (this.hitpoints === 0) {
      return;
    }
    const dealt = Math.min(amount, this.hitpoints);
    this.hitpoints -= dealt;
    this.hits.push({ amount: dealt, tick, hitpoints: this.hitpoints, ...cause });
    this.dying ||= this.hitpoints === 0;
  }

  /** Heals to full, as a healer's spray does (user). A dying runner stays dying. */
  heal(): void {
    if (!this.dying) {
      this.hitpoints = this.maxHitpoints;
    }
  }

  /**
   * Takes a blue egg that landed this tick, after the runner acted. The stun pauses its cycle and drops its food, and
   * saves a dying runner. A dead one becomes a zombie that heads for the launcher. It never despawns, so the trap
   * keeps its charge, and its death stays counted.
   */
  takeBlue(tick: number, launcher: Tile): void {
    if (this.despawnIn !== null && !this.dying) {
      // it is escaping
      return;
    }
    const shift = blueCycleShift(this);
    this.cycleTick = ((this.cycleTick - 1 - shift + CYCLE_LENGTH) % CYCLE_LENGTH) + 1;
    if (this.diedOn !== null) {
      this.deathCounted = true;
      this.diedOn = null;
      this.animatesOn = null;
      this.despawnIn = null;
      this.destination = launcher;
    }
    this.dying = false;
    this.trapKill = false;
    this.diedThisTick = false;
    this.target = null;
    this.stun.start(tick);
  }

  say(text: RunnerSpeech, tick: number): void {
    this.speech = { text, tick };
  }
}

/**
 * Returns the cycle ticks a blue egg sets the runner back: 1 while dying, then 1 or 2 on the first or second tick of
 * its death animation (comprehensive defender guide, BaSim).
 */
function blueCycleShift({ diedOn, dying, despawnIn }: Runner): number {
  if (diedOn === null) {
    return dying ? 1 : 0;
  }
  // the countdown reads 2 then 1 over the animation, after a 3 for a runner that died standing still
  return 3 - despawnIn!;
}
