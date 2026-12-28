import type { CombatNpcView, AttackerApi, Tile, WeaponKind } from "../../core/api";
import { chebyshev, sameTile, tile } from "../../core/tile";
import { rangeOf } from "./bows";
import { npcKey } from "./combat-tags";
import { tilesBySteps } from "./tiles-by-steps";
import { luredTo } from "../penance/healer-targets";

/**
 * Returns whether the player must not stand on the tile the given ticks from now, e.g. one the healer spawn sees.
 *
 * @category Staying out of sight
 */
export type OffLimits = (a: AttackerApi, at: Tile, ticksAhead: number) => boolean;

// the most walks previewed for a spot, nearest first
const MAX_PREVIEWS = 8;
// the most walks previewed for a way out, which may have to go around walls
const EXIT_PREVIEWS = 16;
// the most steps to a way out
const EXIT_STEPS = 24;
// ticks ahead a way out has to stay allowed, past the next of spawns 6 seconds apart
const EXIT_HORIZON = 12;
// how far a claw spec steps the player away from the npc
const STEP_OUT = 2;
// the tiles a run covers in a tick
const RUN_STEPS = 2;
// how close each kind gets to its target before it stops to attack (the ranger's is the sim's stand-in)
const NPC_RANGE = { fighter: 1, ranger: 7 } as const;

/**
 * Returns whether an attack with the range lands from the tile `at` on an npc standing on `position`: melee (range 1)
 * from a tile beside it, a bow in range and line of sight.
 */
export function hitsFrom(a: AttackerApi, at: Tile, position: Tile, range: number): boolean {
  const distance = chebyshev(at, position);
  if (range === 1) {
    return Math.abs(at.x - position.x) + Math.abs(at.y - position.y) === 1;
  }
  return distance > 0 && distance <= range && a.game.lineOfSight(at, position);
}

// Whether the attack lands from the tile now and after the npc's next step, so the attack's path can't move the player.
// One with a target steps toward it. One without could step anywhere, so a bow keeps a tile in hand and claws can't
// count on it. A fighter re-picks its target at random, so a bow keeps the tile in hand against any npc.
function landsAfterStep(a: AttackerApi, at: Tile, npc: CombatNpcView, range: number): boolean {
  const { position, moving } = npc;
  const reach = range > 1 ? range - 1 : range;
  if (luredTo(a, npc) === null) {
    return !(moving && range === 1) && hitsFrom(a, at, position, reach);
  }
  return hitsFrom(a, at, position, reach) && hitsFrom(a, at, nextStep(a, npc), reach);
}

// the tile an npc with a target steps to next: toward the target until in its range, ignoring what blocks it
function nextStep(a: AttackerApi, npc: CombatNpcView): Tile {
  const { kind, position } = npc;
  const to = luredTo(a, npc) ?? position;
  if (chebyshev(position, to) <= NPC_RANGE[kind]) {
    return position;
  }
  return tile(position.x + Math.sign(to.x - position.x), position.y + Math.sign(to.y - position.y));
}

/**
 * The tiles a fight attacks from without standing on off-limits tiles, worked out once a tick for each npc. An attack
 * clicked from a spot can't walk the player onto one: it lands whatever the npc does next, or it lands now from a tile
 * a run's 2 steps can't take off-limits. Of the spots a walk reaches soonest, the westmost goes first, so attackers
 * stay as far west as they can.
 *
 * @category Staying out of sight
 */
export class AttackSpots {
  readonly #a: AttackerApi;
  readonly #offLimits: OffLimits;
  #tick = -1;
  readonly #spots = new Map<string, Tile | null>();
  readonly #kept = new Map<string, boolean>();
  #mustLeave: boolean | undefined;

  constructor(a: AttackerApi, offLimits: OffLimits) {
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

  /** Returns whether an attack clicked now gets into the range, or one from another allowed tile does. */
  reaches(npc: CombatNpcView, range: number): boolean {
    return this.attackPathClear(npc, range) || this.spot(npc, range) !== null;
  }

  /** Returns whether the weapon hits the npc from the player's tile without the attack walking the player off-limits. */
  reachesFromHere(npc: CombatNpcView, weapon: WeaponKind): boolean {
    const spot = this.spot(npc, rangeOf(weapon));
    return spot !== null && sameTile(spot, this.#a.me.position);
  }

  /** Returns whether an attack clicked on the npc now runs the player into the range without landing off-limits. */
  attackPathClear(npc: CombatNpcView, range: number): boolean {
    const a = this.#a;
    if (hitsFrom(a, a.me.position, npc.position, range)) {
      return true;
    }
    for (const [i, landing] of a.previewLandings(a.clicks.walk(npc.position)).entries()) {
      if (this.#off(landing, i + 1)) {
        return false;
      }
      if (hitsFrom(a, landing, npc.position, range)) {
        return true;
      }
    }
    return true;
  }

  /**
   * Returns whether the player could land on an off-limits tile next tick, by walking or by stepping toward the npc to
   * attack it with the weapon (the worn one by default).
   */
  steppingOff(npc?: CombatNpcView, range = rangeOf(this.#a.me.weapon)): boolean {
    const a = this.#a;
    const [next] = a.previewLandings();
    if (this.offHere() || (next !== undefined && this.#off(next, 1))) {
      return true;
    }
    // the view the caller holds may be from an earlier tick
    const now = npc === undefined ? undefined : a.game.combatNpcs.find((each) => npcKey(each) === npcKey(npc));
    return now !== undefined && !landsAfterStep(a, a.me.position, now, range) && this.#near(a.me.position);
  }

  /** Returns whether a walk's landings, one a tick from the next, land on no off-limits tile. */
  walkClear(landings: readonly Tile[]): boolean {
    return landings.every((t, i) => !this.#off(t, i + 1));
  }

  /**
   * Returns whether the player has to leave its tile now. It's off-limits, or waiting longer would leave no allowed way
   * out, e.g. in the spawn's sight with a spawn coming.
   */
  offHere(): boolean {
    this.#refresh();
    this.#mustLeave ??= this.#off(this.#a.me.position) || this.#exit(true) === null;
    return this.#mustLeave;
  }

  /** Returns the walk out of an off-limits tile that's over soonest, or null. */
  escape(): Tile | null {
    return this.#exit(false);
  }

  // whether the tile is allowed on every tick up to the horizon
  #staysAllowed(at: Tile): boolean {
    for (let ahead = 0; ahead <= EXIT_HORIZON; ahead++) {
      if (this.#off(at, ahead)) {
        return false;
      }
    }
    return true;
  }

  // the tile a walk reaches soonest that stays allowed past the next spawn, or the player's own if it does
  #exit(strict: boolean): Tile | null {
    const here = this.#a.me.position;
    if (this.#staysAllowed(here)) {
      return here;
    }
    const around: Tile[] = [];
    for (const { at } of tilesBySteps(this.#a, here, EXIT_STEPS)) {
      if (this.#staysAllowed(at) && around.push(at) === EXIT_PREVIEWS) {
        break;
      }
    }
    return this.#reachable(around, strict, EXIT_PREVIEWS);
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
      this.#mustLeave = undefined;
    }
  }

  #off(at: Tile, ticksAhead = 0): boolean {
    this.#refresh();
    const key = `${at.x},${at.y} ${ticksAhead}`;
    if (!this.#kept.has(key)) {
      this.#kept.set(key, this.#offLimits(this.#a, at, ticksAhead));
    }
    return this.#kept.get(key)!;
  }

  // whether a run's 2 steps from the tile can land off-limits
  #near({ x, y }: Tile): boolean {
    for (let dx = -RUN_STEPS; dx <= RUN_STEPS; dx++) {
      for (let dy = -RUN_STEPS; dy <= RUN_STEPS; dy++) {
        if (this.#off(tile(x + dx, y + dy), 1)) {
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
    if (this.#attacksFrom(here, npc, range) && !this.offHere()) {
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

  // The tile a walk reaches soonest of the nearest few, the westmost of those as soon. A strict walk lands on no
  // off-limits tile on the way.
  #reachable(tiles: Tile[], strict = true, previews = MAX_PREVIEWS): Tile | null {
    const here = this.#a.me.position;
    const ticks = (t: Tile) => Math.ceil(chebyshev(here, t) / RUN_STEPS);
    const sorted = tiles.sort((p, q) => ticks(p) - ticks(q) || p.x - q.x);
    let best: { at: Tile; ticks: number } | null = null;
    for (const at of sorted.slice(0, previews)) {
      const landings = this.#a.previewLandings(this.#a.clicks.walk(at));
      const end = landings.at(-1) ?? here;
      const fine = sameTile(end, at) && (!strict || this.walkClear(landings));
      if (fine && (best === null || landings.length < best.ticks)) {
        best = { at, ticks: landings.length };
      }
    }
    return best?.at ?? null;
  }
}
