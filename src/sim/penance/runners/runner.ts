import { Stun } from "../../cannon/stun";
import type { GroundItem } from "../../items/ground-items";
import { hitLands, recordHit, type Hit, type HitCause } from "../hits";
import { deathTick } from "../npc-death";
import type { WaveRolls } from "../../rolls/wave-rolls";
import { regenIsDue } from "../regen";
import { RunnerTimers } from "./runner-timers";
import type { Tile } from "../../tile";
import type { PenanceStep } from "../trail";

const RUNNER_HITPOINTS = 5;

export type RunnerSpeech = "Chomp, chomp." | "Blughhhh." | "Raaa!" | "Urghhh!";
export type Direction = "south" | "west" | "east";

const FORCED: Record<string, Direction> = { s: "south", w: "west", e: "east" };

export class Runner {
  /** Its number among all penance, which orders their turns. */
  index = 0;
  readonly timers = new RunnerTimers();
  target: GroundItem | null = null;
  destination: Tile;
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
  // regeneration starts counting this long after the spawn, which blue eggs push back
  private regenDelay = 1;
  diedOn: number | null = null;
  /** The tick its death animation starts, 2 ticks before it despawns. */
  animatesOn: number | null = null;
  diedThisTick = false;
  /** Ticks until the runner leaves the arena, once it has died or reached the cave. */
  despawnIn: number | null = null;
  previousPosition: Tile;
  /** Every step it has taken, oldest first. */
  readonly trail: PenanceStep[] = [];
  speech: { readonly text: RunnerSpeech; readonly tick: number } | null = null;
  /** The last tick the runner searched for food, which needs a player within render distance. */
  searchedOn: number | null = null;
  /** Whether the runner used up its forced movements and rolled one. */
  rolledFreely = false;
  /** The direction of each free movement so far, as anyone watching would have seen. */
  readonly freeMovements: Direction[] = [];
  private movementsRolled = 0;

  constructor(
    /** The spawn order among runners, from 1. */
    readonly id: number,
    public position: Tile,
    /** How close food must be for the runner to start targeting, 4 or 5 tiles by defender level. */
    readonly huntRange: number,
    /** Free movement directions to use before rolling, as "s", "w" and "e" letters. */
    private readonly forcedMovements = "",
  ) {
    this.destination = position;
    this.previousPosition = position;
  }

  /** Picks the next free movement direction, forced if set. */
  rollDirection(rolls: WaveRolls): Direction {
    const direction = FORCED[this.forcedMovements.charAt(this.movementsRolled++)] ?? this.roll(rolls);
    this.freeMovements.push(direction);
    return direction;
  }

  private roll(rolls: WaveRolls): Direction {
    this.rolledFreely = true;
    return rolls.runnerMove(this);
  }

  /**
   * Takes an egg's hit. A hit after the killing one on the same tick shows a 0.
   */
  takeHit(amount: number, tick: number, cause: HitCause): void {
    if (hitLands(this, tick)) {
      recordHit(this, amount, tick, cause);
      this.dying ||= this.hitpoints === 0;
    }
  }

  /** Returns whether an egg killed it this tick without overkill, so it still acts and its death waits a tick. */
  actsBeforeDeath(tick: number): boolean {
    return this.hitpoints === 0 && !this.trapKill && (deathTick(this.hits, () => false) ?? tick) > tick;
  }

  /** Regenerates 1 hitpoint if it's due and the runner is hurt but not dying. Returns whether it did. */
  regenerate(tick: number): boolean {
    const hurt = this.hitpoints > 0 && this.hitpoints < this.maxHitpoints;
    if (!hurt || this.dying || !regenIsDue(this.spawnedOn + this.regenDelay, tick)) {
      return false;
    }
    this.hitpoints++;
    return true;
  }

  /** Heals to full, as a healer's spray does. A dying runner stays dying. */
  heal(): void {
    if (!this.dying) {
      this.hitpoints = this.maxHitpoints;
    }
  }

  /**
   * Takes a blue egg that landed this tick, after the runner acted. The stun pauses its timers and saves a dying
   * runner. A dead one becomes a zombie, which never despawns, so the trap keeps its charge, and its death stays
   * counted. A zombie or a runner with no food target then heads for the launcher, and any other runner keeps its
   * target.
   */
  takeBlue(tick: number, launcher: Tile): void {
    if (this.despawnIn !== null && !this.dying) {
      // it is escaping
      return;
    }
    this.timers.shift(-blueSetback(this));
    if (this.diedOn !== null) {
      this.deathCounted = true;
      this.diedOn = null;
      this.animatesOn = null;
      this.despawnIn = null;
      this.target = null;
    }
    if (this.target === null) {
      this.destination = launcher;
    }
    this.dying = false;
    this.trapKill = false;
    this.diedThisTick = false;
    this.regenDelay += this.stun.start(tick);
  }

  say(text: RunnerSpeech, tick: number): void {
    this.speech = { text, tick };
  }
}

/**
 * Returns the ticks a blue egg sets the runner's timers back: 1 while dying, then 1 or 2 on the first or second tick of
 * its death animation.
 */
function blueSetback({ diedOn, dying, despawnIn, trapKill }: Runner): number {
  if (diedOn === null) {
    return dying ? 1 : 0;
  }
  if (!trapKill) {
    // its death animation can still be waiting for it to stand still
    return Math.max(1, 3 - despawnIn!);
  }
  // the countdown reads 2 then 1 over the animation, after a 3 for a runner that died standing still
  return 3 - despawnIn!;
}
