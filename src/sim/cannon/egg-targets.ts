import type { Game } from "../game";
import type { Hit, HitCause } from "../penance/hits";
import { CANNON_RANGE, ZONE_SIZE } from "../../ba-sim/mechanics";
import { chebyshev, type Tile } from "../tile";
import type { Stun } from "./stun";

/** The kinds of penance a shot aims at, as the launcher's menu names them. */
export const EGG_AIMS = ["runner", "healer", "fighter", "ranger"] as const;
export type EggAim = (typeof EGG_AIMS)[number];

/** What an egg can hit. */
export interface EggTarget {
  readonly index: number;
  readonly position: Tile;
  readonly previousPosition: Tile;
  readonly dying: boolean;
  readonly stun: Stun;
  readonly hits: readonly Hit[];
  readonly hitpoints: number;
  takeHit(amount: number, tick: number, cause: HitCause): void;
  takeBlue(tick: number, launcher: Tile): void;
}

const zoneOf = ({ x, y }: Tile) => ({ x: Math.floor(x / ZONE_SIZE), y: Math.floor(y / ZONE_SIZE) });

/**
 * Returns what a shot hits: the nearest of the kind by actual distance, then the westmost zone, the southmost zone, the
 * first to enter its zone, and the lowest index. Tiles are from before this tick's step, as a click reads them.
 */
export function pickEggTarget(game: Game, launcher: Tile, at: EggAim): EggTarget | null {
  const npcs = aimedNpcs(game, at);
  const inRange = npcs.filter(
    (npc) =>
      !npc.dying &&
      !isLeaving(npc) &&
      !npc.stun.holds(game.ticks) &&
      chebyshev(launcher, npc.previousPosition) <= CANNON_RANGE,
  );
  const distance = (npc: EggTarget) =>
    Math.hypot(npc.previousPosition.x - launcher.x, npc.previousPosition.y - launcher.y);
  const sorted = [...inRange].sort((a, b) => {
    const zoneA = zoneOf(a.previousPosition);
    const zoneB = zoneOf(b.previousPosition);
    return (
      distance(a) - distance(b) ||
      zoneA.x - zoneB.x ||
      zoneA.y - zoneB.y ||
      game.zoneEntries.entryOf(a) - game.zoneEntries.entryOf(b) ||
      a.index - b.index
    );
  });
  return sorted[0] ?? null;
}

function aimedNpcs(game: Game, at: EggAim): readonly EggTarget[] {
  switch (at) {
    case "runner":
      return game.runners.list;
    case "healer":
      return game.healers.list;
    default:
      return game.combat[at].list;
  }
}

function isLeaving(npc: EggTarget): boolean {
  return "despawnIn" in npc && npc.despawnIn !== null;
}

/** Orders NPCs as an area search finds them: east zones, then north zones, then the last to enter its zone. */
export function searchOrder<T extends EggTarget>(game: Game, near: readonly T[]): T[] {
  return [...near].sort((a, b) => {
    const zoneA = zoneOf(a.position);
    const zoneB = zoneOf(b.position);
    return (
      zoneB.x - zoneA.x ||
      zoneB.y - zoneA.y ||
      game.zoneEntries.entryOf(b) - game.zoneEntries.entryOf(a) ||
      b.index - a.index
    );
  });
}
