import type { Player } from "../player/player";

/** A hit's splat: the green poison splat (e.g. food, green eggs), a burn, or damage, which shows a block at 0. */
export type HitStyle = "poison" | "burn" | "damage";

/** What dealt a hit. A player's damage shows the client's own splat to them and the other players' one to the rest. */
export interface HitCause {
  readonly style: HitStyle;
  readonly by: Player | null;
  /** The tick a player's attack on a fighter or ranger started. */
  readonly attackedOn?: number;
  /** Whether the hit lands in the NPC's own turn (e.g. its poison), so a kill takes effect that tick. */
  readonly npcTurn?: boolean;
}

/** A hit an NPC took, for hitsplats and its health bar. */
export interface Hit extends HitCause {
  readonly amount: number;
  readonly tick: number;
  /** The NPC's hitpoints after the hit, which its health bar shows. */
  readonly hitpoints: number;
}

/** What takes a hit: an NPC's hitpoints and its hit log. */
interface HitTaker {
  hitpoints: number;
  readonly hits: Hit[];
}

/** Takes the hit off the hitpoints, down to 0, and logs it. */
export function recordHit(npc: HitTaker, amount: number, tick: number, cause: HitCause): void {
  const dealt = Math.min(amount, npc.hitpoints);
  npc.hitpoints -= dealt;
  npc.hits.push({ amount: dealt, tick, hitpoints: npc.hitpoints, ...cause });
}

/** Returns whether a hit lands: on hitpoints left, or as a 0 after the killing hit on the same tick. */
export function hitLands(npc: { readonly hitpoints: number; readonly hits: readonly Hit[] }, tick: number): boolean {
  return npc.hitpoints > 0 || npc.hits.at(-1)?.tick === tick;
}

/** A poison tick, which lands in the NPC's own turn. */
export const POISON: HitCause = { style: "poison", by: null, npcTurn: true };

/** A burn's damage, whose kills take effect a tick later as a player's do. */
export const BURN: HitCause = { style: "burn", by: null };

/** Poison a player dealt at once (e.g. food, a green egg's landing). */
export const DEALT_POISON: HitCause = { style: "poison", by: null };

/** Returns a hit for damage a player dealt. */
export const damageBy = (player: Player, attackedOn?: number): HitCause =>
  attackedOn === undefined ? { style: "damage", by: player } : { style: "damage", by: player, attackedOn };

/** The points of the health bar update the server sends, from the cache's health bar 0. */
export const HEALTH_SCALE = 30;

/** Returns the health bar's points out of HEALTH_SCALE. Hitpoints round down, and only 0 hitpoints gives 0 points. */
export function healthRatio(hitpoints: number, maxHitpoints: number): number {
  return hitpoints > 0 ? 1 + Math.floor(((HEALTH_SCALE - 1) * hitpoints) / maxHitpoints) : 0;
}
