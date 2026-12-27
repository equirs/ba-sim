import type { CombatKind, CombatNpcView, AttackerApi } from "../../core/api";
import { chebyshev } from "../../core/tile";
import { spawnedFrom } from "../penance/combat-npcs";
import type { FightPlan } from "./fighting";
import { SPAWN_INTERVAL_SECONDS } from "../../mechanics";

// the bows' range plus a couple of steps, within which the tagged npc is about to be in range
const ABOUT_IN_RANGE = 11;
// the seconds after the click a tag gets to land
const TAG_WINDOW = 1.8;

/**
 * The spawn an attacker tags first, and the time it clicks the tag.
 *
 * @category Tagging
 */
export interface FirstTag {
  readonly kind: CombatKind;
  /** When the npc spawns, in seconds. */
  readonly spawn: number;
  /** When to click the tag, in seconds. */
  readonly at: number;
}

/**
 * Returns fight plan picks that make an npc of a spawn the attacker's first tag: a bow tag clicked at the time, whose
 * path runs the player into range. The same spawn's npc of the other kind is left alone until the tag has had time to
 * land, or while the tagged one is about to come in range, so the shot isn't spent on it first (e.g. W10's 6s at 9.0).
 *
 * @example
 * ```ts
 * import { attackerScript } from "ba-sim";
 * import { fightCombatNpcs, tagSpawnFirst } from "ba-sim/utils/attacker";
 *
 * export default attackerScript({
 *   id: "six-fighter",
 *   name: "6s fighter first",
 *   role: "attacker",
 *   waves: [10],
 *   *run(m) {
 *     yield* fightCombatNpcs(m, { prefer: "fighter", ...tagSpawnFirst(m, { kind: "fighter", spawn: 6.0, at: 9.0 }) });
 *   },
 * });
 * ```
 *
 * @category Tagging
 */
export function tagSpawnFirst(
  a: AttackerApi,
  { kind, spawn, at }: FirstTag,
): Required<Pick<FightPlan, "tagAt" | "skip">> {
  const ofSpawn = (npc: CombatNpcView) => spawnedFrom(npc, spawn) && !spawnedFrom(npc, spawn + SPAWN_INTERVAL_SECONDS);
  let hit = false;
  const fresh = () => {
    const tagged = a.game.combatNpcs.find((npc) => npc.kind === kind && ofSpawn(npc));
    hit ||= tagged !== undefined && (tagged.dying || tagged.hitsplats.length > 0);
    const near = () => chebyshev(a.me.position, tagged!.position) <= ABOUT_IN_RANGE;
    return tagged !== undefined && !hit && (a.time <= at + TAG_WINDOW || near());
  };
  return {
    tagAt: { time: at, npc: (npc) => npc.kind === kind && ofSpawn(npc) },
    skip: (npc) => npc.kind !== kind && ofSpawn(npc) && fresh(),
  };
}

/**
 * Returns {@link tagSpawnFirst} for wave 10's 6s of the kind, clicked at 9.0 so it doesn't wander off to a teammate.
 *
 * @category Tagging
 */
export function tagSixFirst(a: AttackerApi, kind: CombatKind): ReturnType<typeof tagSpawnFirst> {
  return tagSpawnFirst(a, { kind, spawn: 6.0, at: 9.0 });
}
