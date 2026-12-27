import type { AttackStyle, CombatNpcView, AttackerApi, ScriptSteps } from "../../core/api";
import { FIGHTER_CAVE } from "../../tiles";
import { guessOrder } from "../calls/call-guess";
import { switchTo, tagWithBow } from "./fighting";
import { TICK, waveTick } from "../../core/time";
import { livingSpawnedFrom } from "../penance/combat-npcs";

// the most ticks' run to beside the fighter spawn from which the player claw specs a fresh fighter without a lure
const LURE_FROM_TICKS = 2;
// how long past its usual time a lured fighter may spawn, e.g. after a stall, before the lure gives up
const LATE_SPAWN_LIMIT = 3.0;

interface Armed {
  readonly spawnTime: number;
  /** The style to tag in if the call changes first, or null when it doesn't. */
  readonly guess: AttackStyle | null;
}

/**
 * Lures the fighters a player claw specs, spawning at the times given (e.g. 30.0). A player more than 2 ticks' run from
 * beside the fighter spawn a tick before one wields the called arrows, then tags the fighter with the bow as it spawns,
 * which brings it in to be specced. When the call changes before the tag (e.g. at 30.0), the arrows are a guess at the
 * new call, right 1 time in 3: the first style of `guessOrder`, like the main's other guesses. Pass one to every fight
 * of a script as `FightPlan.lures`, so a lure carries over between them (e.g. past a stall at 30.0). A lure is skipped
 * while `unless` holds, e.g. when the main moves in for the spec instead.
 *
 * @category Specs
 */
export class SpecLures {
  private readonly spawns: number[];
  private armed: Armed | null = null;

  constructor(
    spawns: readonly number[],
    private readonly unless: () => boolean = () => false,
  ) {
    this.spawns = [...spawns];
  }

  /** Returns whether the lure has a step to take this tick, which breaks off a fight. */
  due(a: AttackerApi): boolean {
    this.dropMissed(a);
    // half a tick of margin, since times are floats
    return this.armed !== null || (this.spawns[0] !== undefined && a.time >= this.spawns[0] - TICK - TICK / 2);
  }

  /** Takes the lure's step for this tick, or returns null when it has none. */
  step(a: AttackerApi): ScriptSteps | null {
    if (!this.due(a)) {
      return null;
    }
    if (this.armed === null) {
      return this.arm(a, this.spawns.shift()!);
    }
    const { spawnTime, guess } = this.armed;
    const fighter = spawnedFighter(a, spawnTime);
    if (fighter !== undefined) {
      this.armed = null;
      const attacksOn = Math.max(a.tick + 1, a.me.attackReadyOn);
      return tagWithBow(a, fighter, knowsCallOn(a, attacksOn) ? undefined : (guess ?? undefined));
    }
    if (a.time > spawnTime + LATE_SPAWN_LIMIT) {
      this.armed = null;
      return null;
    }
    return a.wait();
  }

  // a spawn whose wield time passed before any fight looked (e.g. one starting later), or a lure skipped after all
  private dropMissed(a: AttackerApi): void {
    if (this.unless()) {
      this.armed = null;
    }
    while (this.armed === null && this.spawns[0] !== undefined && a.time > this.spawns[0] - TICK / 2) {
      this.spawns.shift();
    }
  }

  private arm(a: AttackerApi, spawnTime: number): ScriptSteps | null {
    if (this.unless() || a.previewLandings(a.clicks.walk(FIGHTER_CAVE)).length <= LURE_FROM_TICKS) {
      return null;
    }
    const current = a.heard;
    // the tag is clicked as the fighter spawns, and attacks a tick later
    const guess = current === null || knowsCallOn(a, waveTick(spawnTime) + 1) ? null : guessOrder(current)[0]!;
    this.armed = { spawnTime, guess };
    return a.send(...switchTo(a, "tag-bow", guess ?? current));
  }
}

// whether the call the player hears now still holds for an attack on the tick
function knowsCallOn(a: AttackerApi, tick: number): boolean {
  return a.heard !== null && tick < a.game.nextCallChange;
}

function spawnedFighter(a: AttackerApi, spawnTime: number): CombatNpcView | undefined {
  return livingSpawnedFrom(a, "fighter", spawnTime);
}
