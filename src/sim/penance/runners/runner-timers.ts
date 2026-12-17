export const AI_PERIOD = 5;
const HUNT_PERIOD = 3;
// cycle ticks in the defender guide's cycle, which spans two AI runs
export const CYCLE_LENGTH = 2 * AI_PERIOD;
// Npc Int after bad food, which counts down 1 per AI run to the random walk at 1
const BLUGH_NPC_INT = 4;
// the hunt timer at the start of a hunt state, by the cycle model's movement count
const HUNT_TIMER_BY_COUNT: Record<number, number> = { 1: 0, 2: 2, 3: 1 };
const COUNT_BY_HUNT_TIMER = [1, 3, 2];

/**
 * The runner's AI timer, Npc Int and hunt timer, from the runner cycle chart (notes/bastrats/runnercycle.png). Npc Int
 * is 0 to hunt, 1 to walk randomly and 2-4 after bad food. The cycle tick, movement count and blugh cooldown read the
 * same state in the defender guide's 10-tick cycle terms, as if the hunt timer won't pause again.
 */
export class RunnerTimers {
  aiTimer = 0;
  npcInt = 0;
  hunting = false;
  huntTimer = 0;
  // whether a target, crash or bad food reset the hunt timer since the last hunt state started
  private reset = true;

  /** Sets the timers to match a cycle tick, movement count and blugh cooldown. */
  setCycle(cycleTick: number, movementCount: number, blughCooldown: number): void {
    this.aiTimer = (cycleTick - 1) % AI_PERIOD;
    this.hunting = false;
    this.huntTimer = 0;
    this.reset = true;
    if (blughCooldown > 0) {
      this.npcInt = blughCooldown + 1;
      return;
    }
    this.npcInt = cycleTick <= AI_PERIOD ? 0 : 1;
    if (movementCount === 0) {
      return;
    }
    this.reset = false;
    if (this.npcInt === 0) {
      this.hunting = true;
      this.huntTimer = (HUNT_TIMER_BY_COUNT[movementCount]! + this.aiTimer) % HUNT_PERIOD;
    } else {
      this.huntTimer = HUNT_TIMER_BY_COUNT[(movementCount % 3) + 1]!;
    }
  }

  /** The tick of the 10-tick cycle, from 1. A runner spawns on cycle tick 1. */
  get cycleTick(): number {
    return this.aiTimer + 1 + (this.npcInt % 2 === 1 ? AI_PERIOD : 0);
  }

  /** Cycle starts and middles left before a runner that ate bad food targets again. */
  get blughCooldown(): number {
    return Math.max(this.npcInt - 1, 0);
  }

  /**
   * Free movements since the runner last targeted food, counted 1 to 3 and then around again. Together with the cycle
   * tick it gives the same hunt ticks as the timers.
   */
  get movementCount(): number {
    if (this.reset || this.npcInt > 1) {
      return 0;
    }
    if (this.npcInt === 1) {
      // the count the next hunt state starts on, less 1
      return ((COUNT_BY_HUNT_TIMER[this.huntTimer]! + 1) % 3) + 1;
    }
    const atStart = (this.huntTimer - this.aiTimer + 2 * HUNT_PERIOD) % HUNT_PERIOD;
    return COUNT_BY_HUNT_TIMER[atStart]!;
  }

  get aiRunsNextTick(): boolean {
    return this.aiTimer === AI_PERIOD - 1;
  }

  get huntsNextTick(): boolean {
    return this.hunting && this.huntTimer === HUNT_PERIOD - 1;
  }

  /** Advances the AI timer. Returns whether the AI runs this tick. */
  advanceAi(): boolean {
    this.aiTimer = (this.aiTimer + 1) % AI_PERIOD;
    return this.aiTimer === 0;
  }

  /** Advances the hunt timer while hunting. Returns whether the runner hunts this tick. */
  advanceHunt(): boolean {
    if (!this.hunting) {
      return false;
    }
    this.huntTimer = (this.huntTimer + 1) % HUNT_PERIOD;
    return this.huntTimer === 0;
  }

  /** Runs the AI: steps Npc Int down, from 0 back up to 1, and starts or stops hunting with it. */
  runAi(): void {
    this.npcInt = this.npcInt === 0 ? 1 : this.npcInt - 1;
    this.hunting = this.npcInt === 0;
    if (this.hunting) {
      this.reset = false;
    }
  }

  /** Moves the cycle tick by the given ticks, keeping the movement count and blugh cooldown. */
  shiftCycle(ticks: number): void {
    const cycleTick = ((this.cycleTick - 1 + ticks + CYCLE_LENGTH) % CYCLE_LENGTH) + 1;
    this.setCycle(cycleTick, this.movementCount, this.blughCooldown);
  }

  /** Stops hunting and resets the hunt timer, after targeting food or losing it. */
  stopHunt(): void {
    this.hunting = false;
    this.huntTimer = 0;
    this.reset = true;
  }

  blugh(): void {
    this.stopHunt();
    this.npcInt = BLUGH_NPC_INT;
  }
}
