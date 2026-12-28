import { RUNNER_CORE_TICKS, RUNNER_HUNT_TICKS } from "../../../ba-sim/mechanics";

// Npc Int after bad food, which counts down 1 per round of the core timer to the free movement at 1
const BLUGH_NPC_INT = 4;

/** The runner's core timer, Npc Int and hunt timer. Npc Int is 0 to hunt, 1 to move freely and 2-4 after bad food. */
export class RunnerTimers {
  coreTimer = 0;
  npcInt = 0;
  hunting = false;
  huntTimer = 0;
  // whether a target, crash or bad food reset the hunt timer since the last hunt state started
  private reset = true;

  get coreRunsNextTick(): boolean {
    return this.coreTimer === RUNNER_CORE_TICKS - 1;
  }

  get huntsNextTick(): boolean {
    return this.hunting && this.huntTimer === RUNNER_HUNT_TICKS - 1;
  }

  /** Advances the core timer. Returns whether it starts over this tick, which {@link runCore} is due on. */
  advanceCore(): boolean {
    this.coreTimer = (this.coreTimer + 1) % RUNNER_CORE_TICKS;
    return this.coreTimer === 0;
  }

  /** Advances the hunt timer while hunting. Returns whether the runner hunts this tick. */
  advanceHunt(): boolean {
    if (!this.hunting) {
      return false;
    }
    this.huntTimer = (this.huntTimer + 1) % RUNNER_HUNT_TICKS;
    return this.huntTimer === 0;
  }

  /** Starts a new round of the core timer: steps Npc Int down, or from 0 up to 1, and only hunts while it is 0. */
  runCore(): void {
    this.npcInt = this.npcInt === 0 ? 1 : this.npcInt - 1;
    this.hunting = this.npcInt === 0;
    if (this.hunting) {
      this.reset = false;
    }
  }

  /**
   * Moves the core timer by the given ticks, back if negative. Going past either end of a hunt state and the free
   * movement after it wraps around to the other end, so the hunt timer still starts that hunt state on the same value.
   */
  shift(ticks: number): void {
    if (this.npcInt > 1) {
      this.coreTimer = modulo(this.coreTimer + ticks, RUNNER_CORE_TICKS);
      return;
    }
    const huntedFor = this.npcInt === 0 ? this.coreTimer : RUNNER_CORE_TICKS;
    const huntStart = this.huntTimer - huntedFor;
    const at = modulo(this.npcInt * RUNNER_CORE_TICKS + this.coreTimer + ticks, 2 * RUNNER_CORE_TICKS);
    this.npcInt = Math.floor(at / RUNNER_CORE_TICKS);
    this.coreTimer = at % RUNNER_CORE_TICKS;
    if (!this.reset) {
      this.hunting = this.npcInt === 0;
      this.huntTimer = modulo(huntStart + (this.hunting ? this.coreTimer : RUNNER_CORE_TICKS), RUNNER_HUNT_TICKS);
    }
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

function modulo(value: number, by: number): number {
  return ((value % by) + by) % by;
}
