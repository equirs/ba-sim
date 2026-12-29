import type { Hit, HitStyle } from "../penance/hits";
import { PlayerPoison } from "./poison";

/** Every player's hitpoints level, which each wave starts full at. */
export const PLAYER_HITPOINTS = 99;
// natural regen heals 1 every 100 ticks, on a timer each player brings into the wave
export const REGEN_INTERVAL = 100;

/** A hit on its way to a player, which shows on the tick it lands. */
export interface PendingPlayerHit {
  readonly amount: number;
  readonly landsOn: number;
  readonly style: HitStyle;
  /** A locator orb's splat, which doesn't break the scroller's interface like other splats. */
  readonly fromOrb?: true;
  /** The tick a ranged attack was fired. It keeps the scroller's interfaces closed until it lands. */
  readonly rangedFiredOn?: number;
  /** A penance attack's or wrong-style recoil's hit, which puts the player in combat. Poison doesn't. */
  readonly combat?: true;
}

/** A player's hitpoints, poison and the splats they took. */
export class PlayerHealth {
  hitpoints = PLAYER_HITPOINTS;
  readonly maxHitpoints = PLAYER_HITPOINTS;
  readonly poison = new PlayerPoison();
  /** The hits that landed, oldest first. */
  readonly hits: Hit[] = [];
  /** The tick the player's hitpoints ran out. */
  diedOn: number | null = null;
  private pending: PendingPlayerHit[] = [];
  // the tick a combat hit last landed
  private combatHitOn: number | null = null;

  /** Takes the tick of the wave the regen timer first heals on, from 1 to 100. */
  constructor(private readonly firstRegenOn: number) {}

  get dead(): boolean {
    return this.diedOn !== null;
  }

  queue(hit: PendingPlayerHit): void {
    this.pending.push(hit);
  }

  /** Returns whether a combat hit landed within the last ticks given, which blocks emotes and other peaceful stalls. */
  inCombat(tick: number, within: number): boolean {
    return this.combatHitOn !== null && tick < this.combatHitOn + within;
  }

  /**
   * Returns whether a stall started on `since` holds a hit or poisoning on the tick, now or later. It holds a ranged
   * attack from the tick it's fired.
   */
  holdsHit(since: number, tick: number): boolean {
    const struck = (this.hits.at(-1)?.tick ?? -1) >= since || this.poison.sprayedOn >= since;
    return struck || this.pending.some(({ rangedFiredOn, landsOn }) => rangedFiredOn !== undefined || landsOn <= tick);
  }

  /** Returns whether a ranged attack is still on its way to the player after the tick. */
  shotInFlight(tick: number): boolean {
    return this.pending.some(({ rangedFiredOn, landsOn }) => rangedFiredOn !== undefined && landsOn > tick);
  }

  /** Takes the player out of combat, as any penance death does in BA. */
  leaveCombat(): void {
    this.combatHitOn = null;
  }

  /** Heals up to full health and returns how much it healed. */
  heal(amount: number): number {
    const healed = Math.min(amount, this.maxHitpoints - this.hitpoints);
    this.hitpoints += healed;
    return healed;
  }

  /** Lands the tick's hits and poison, then heals by regen. Each splat caps at the hitpoints left. Returns those landed. */
  land(tick: number): PendingPlayerHit[] {
    if (this.dead) {
      return [];
    }
    const due = this.pending.filter(({ landsOn }) => landsOn === tick);
    this.pending = this.pending.filter(({ landsOn }) => landsOn > tick);
    const poison = this.poison.hitOn(tick);
    if (poison !== null) {
      due.push({ amount: poison, landsOn: tick, style: "poison" });
    }
    for (const { amount, style, combat } of due) {
      if (combat === true) {
        this.combatHitOn = tick;
      }
      const dealt = Math.min(amount, this.hitpoints);
      this.hitpoints -= dealt;
      this.hits.push({ amount: dealt, tick, hitpoints: this.hitpoints, style, by: null });
    }
    if (this.hitpoints === 0) {
      this.diedOn = tick;
    } else if (tick >= this.firstRegenOn && (tick - this.firstRegenOn) % REGEN_INTERVAL === 0) {
      this.hitpoints = Math.min(this.hitpoints + 1, this.maxHitpoints);
    }
    return due;
  }
}
