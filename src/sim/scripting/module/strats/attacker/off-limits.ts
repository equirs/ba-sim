import type { CombatNpcView, PlayerApi, Tile, WeaponKind } from "../../core/api";
import { chebyshev, sameTile, tile } from "../../core/tile";
import { rangeOf } from "./bows";
import { npcKey } from "./combat-tags";

/** Returns whether the player must not stand on the tile now, e.g. one the healer spawn sees. */
export type OffLimits = (a: PlayerApi, at: Tile) => boolean;

// the most walks previewed for a spot, nearest first
const MAX_PREVIEWS = 8;
// how far a claw spec steps the player away from the npc
const STEP_OUT = 2;
// the tiles a run covers in a tick
const RUN_STEPS = 2;
// how close each kind gets to its target before it stops to attack (the ranger's is the sim's stand-in)
const NPC_RANGE = { fighter: 1, ranger: 7 } as const;

/**
 * Holds for the tiles the healer spawn sees while healers are still to spawn, since a fresh healer picks a target among
 * the players its spawn sees (user, W10 2a).
 */
export const inSpawnSight: OffLimits = (a, at) =>
  a.game.healersOut < a.game.healersTotal && a.game.healerSpawnCanSee(at);

/** Returns an {@link OffLimits} for the healer spawn's sight before the time, e.g. 30.0 for the first call (user, W10 main). */
export function inSpawnSightBefore(time: number): OffLimits {
  return (a, at) => a.time < time && inSpawnSight(a, at);
}

/**
 * Returns whether an attack with the range lands from the tile `at` on an npc standing on `position`: melee (range 1)
 * from a tile beside it, a bow in range and line of sight.
 */
export function hitsFrom(a: PlayerApi, at: Tile, position: Tile, range: number): boolean {
  const distance = chebyshev(at, position);
  if (range === 1) {
    return Math.abs(at.x - position.x) + Math.abs(at.y - position.y) === 1;
  }
  return distance > 0 && distance <= range && a.game.lineOfSight(at, position);
}

// Whether the attack lands from the tile now and after the npc's next step, so the attack's path can't move the player.
// One with a target steps toward it. One without could step anywhere, so a bow keeps a tile in hand and claws can't
// count on it. A fighter re-picks its target at random, so a bow keeps the tile in hand against any npc.
function landsAfterStep(a: PlayerApi, at: Tile, npc: CombatNpcView, range: number): boolean {
  const { position, target, moving } = npc;
  const reach = range > 1 ? range - 1 : range;
  if (target === null) {
    return !(moving && range === 1) && hitsFrom(a, at, position, reach);
  }
  return hitsFrom(a, at, position, reach) && hitsFrom(a, at, nextStep(a, npc), reach);
}

// the tile an npc with a target steps to next: toward the target until in its range, ignoring what blocks it
function nextStep(a: PlayerApi, { kind, position, target }: CombatNpcView): Tile {
  const to = target === null ? position : a.game.player(target).position;
  if (chebyshev(position, to) <= NPC_RANGE[kind]) {
    return position;
  }
  return tile(position.x + Math.sign(to.x - position.x), position.y + Math.sign(to.y - position.y));
}

/**
 * The tiles a fight attacks from without standing on off-limits tiles, worked out once a tick for each npc. An attack
 * clicked from a spot can't walk the player onto one: it lands whatever the npc does next, or it lands now from a tile
 * a run's 2 steps can't take off-limits. Of the spots a walk reaches soonest, the westmost goes first, so attackers stay
 * as far west as they can (user, W10).
 */
export class AttackSpots {
  readonly #a: PlayerApi;
  readonly #offLimits: OffLimits;
  #tick = -1;
  readonly #spots = new Map<string, Tile | null>();
  readonly #kept = new Map<string, boolean>();

  constructor(a: PlayerApi, offLimits: OffLimits) {
    this.#a = a;
    this.#offLimits = offLimits;
  }

  /** Returns the tile to attack the npc from with the range: the player's own if the attack lands from there, or null. */
  spot(npc: CombatNpcView, range: number): Tile | null {
    this.#refresh();
    const key = `${npcKey(npc)} ${range}`;
    if (!this.#spots.has(key)) {
      this.#spots.set(key, this.#find(npc, range));
    }
    return this.#spots.get(key)!;
  }

  /** Returns whether the weapon hits the npc from the player's tile without the attack walking the player off-limits. */
  reachesFromHere(npc: CombatNpcView, weapon: WeaponKind): boolean {
    const spot = this.spot(npc, rangeOf(weapon));
    return spot !== null && sameTile(spot, this.#a.me.position);
  }

  /**
   * Returns whether the player could land on an off-limits tile next tick: on the walk, or on the steps an attack on the
   * npc takes when the worn weapon may not land from here.
   */
  steppingOff(npc?: CombatNpcView): boolean {
    const a = this.#a;
    const [next] = a.previewLandings();
    if (next !== undefined && this.#off(next)) {
      return true;
    }
    // the view the caller holds may be from an earlier tick
    const now = npc === undefined ? undefined : a.game.combatNpcs.find((each) => npcKey(each) === npcKey(npc));
    return (
      now !== undefined && !landsAfterStep(a, a.me.position, now, rangeOf(a.me.weapon)) && this.#near(a.me.position)
    );
  }

  /** Returns a walk to a tile away from the npc after a claw spec, off the off-limits tiles, if one is in reach. */
  stepOut(npc: CombatNpcView): Tile | null {
    const { x, y } = this.#a.me.position;
    const around: Tile[] = [];
    for (let dx = -STEP_OUT; dx <= STEP_OUT; dx++) {
      for (let dy = -STEP_OUT; dy <= STEP_OUT; dy++) {
        around.push(tile(x + dx, y + dy));
      }
    }
    return this.#reachable(around.filter((t) => chebyshev(t, npc.position) >= STEP_OUT && !this.#off(t)));
  }

  #refresh(): void {
    if (this.#tick !== this.#a.tick) {
      this.#tick = this.#a.tick;
      this.#spots.clear();
      this.#kept.clear();
    }
  }

  #off(at: Tile): boolean {
    this.#refresh();
    const key = `${at.x},${at.y}`;
    if (!this.#kept.has(key)) {
      this.#kept.set(key, this.#offLimits(this.#a, at));
    }
    return this.#kept.get(key)!;
  }

  // whether a run's 2 steps from the tile can land off-limits
  #near({ x, y }: Tile): boolean {
    for (let dx = -RUN_STEPS; dx <= RUN_STEPS; dx++) {
      for (let dy = -RUN_STEPS; dy <= RUN_STEPS; dy++) {
        if (this.#off(tile(x + dx, y + dy))) {
          return true;
        }
      }
    }
    return false;
  }

  #attacksFrom(at: Tile, npc: CombatNpcView, range: number): boolean {
    const lands = () => landsAfterStep(this.#a, at, npc, range);
    return !this.#off(at) && (lands() || (hitsFrom(this.#a, at, npc.position, range) && !this.#near(at)));
  }

  #find(npc: CombatNpcView, range: number): Tile | null {
    const here = this.#a.me.position;
    if (this.#attacksFrom(here, npc, range)) {
      return here;
    }
    const spots: Tile[] = [];
    for (let dx = -range; dx <= range; dx++) {
      for (let dy = -range; dy <= range; dy++) {
        const at = tile(npc.position.x + dx, npc.position.y + dy);
        if (this.#attacksFrom(at, npc, range)) {
          spots.push(at);
        }
      }
    }
    return this.#reachable(spots);
  }

  // the nearest tile a walk reaches without landing on an off-limits tile, the westmost of those as near
  #reachable(tiles: Tile[]): Tile | null {
    const here = this.#a.me.position;
    const ticks = (t: Tile) => Math.ceil(chebyshev(here, t) / RUN_STEPS);
    const sorted = tiles.sort((p, q) => ticks(p) - ticks(q) || p.x - q.x);
    for (const at of sorted.slice(0, MAX_PREVIEWS)) {
      const landings = this.#a.previewLandings(this.#a.clicks.walk(at));
      const end = landings.at(-1) ?? here;
      if (sameTile(end, at) && landings.every((t) => !this.#off(t))) {
        return at;
      }
    }
    return null;
  }
}
