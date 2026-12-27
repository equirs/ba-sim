import { HIT_INTERVAL } from "../../sim/health/poison";
import { barHitpoints } from "../../sim/penance/healers/healer";
import type { Player } from "../../sim/player/player";
import type { TeamMember } from "./game-view";
import { BAR_TICKS } from "../sightings/health-bars";
import { barRange, likeliest } from "../sightings/health-range";

// ticks a hitsplat shows for
const SPLAT_TICKS = 2;

/**
 * What a player knows of teammates' health. A healer reads all hitpoints from the BA interface at all times. Other
 * roles read a teammate's health bar while it shows in view, and assume full health before they've seen one. Poison
 * shows to everyone only as splats seen in view.
 */
export class TeammateHealth {
  readonly #viewer: Player | null;
  readonly #exact: boolean;
  // the latest reading of each teammate's health bar
  readonly #readings = new Map<Player, number>();
  // the tick of each teammate's latest poison splat seen
  readonly #poisonSeen = new Map<Player, number>();

  /** Takes the player whose eyes it sees through, if any, and the team. */
  constructor(viewer: Player | null, team: readonly TeamMember[]) {
    this.#viewer = viewer;
    this.#exact = viewer === null || team.some(({ player, role }) => player === viewer && role === "healer");
  }

  /** Reads the health bars of the teammates in view that show one this tick. */
  observe(inView: readonly Player[], tick: number): void {
    for (const player of inView) {
      const { hits, hitpoints, maxHitpoints } = player.health;
      const last = hits.at(-1);
      if (last !== undefined && tick - last.tick < BAR_TICKS) {
        this.#readings.set(player, likeliest(barRange(barHitpoints(hitpoints, maxHitpoints), maxHitpoints)));
      }
      const poison = hits.filter(({ style }) => style === "poison").at(-1);
      if (poison !== undefined && tick - poison.tick < SPLAT_TICKS) {
        this.#poisonSeen.set(player, poison.tick);
      }
    }
  }

  /** Returns whether the teammate is poisoned as the player knows it: a poison splat seen within a poison interval. */
  poisoned(player: Player, tick: number): boolean {
    if (player === this.#viewer || this.#viewer === null) {
      return player.health.poison.active;
    }
    const seen = this.#poisonSeen.get(player);
    return seen !== undefined && tick - seen <= HIT_INTERVAL;
  }

  /** Returns the teammate's hitpoints as the player knows them. */
  hitpoints(player: Player): number {
    const { hitpoints, maxHitpoints } = player.health;
    if (this.#exact || player === this.#viewer) {
      return hitpoints;
    }
    return this.#readings.get(player) ?? maxHitpoints;
  }
}
