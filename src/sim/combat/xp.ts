import type { CombatNpc } from "../penance/combat-npcs/combat-npc";
import type { Game } from "../game";
import type { Player } from "../player/player";
import type { WeaponStyle } from "./weapons";

export type CombatSkill = "attack" | "strength" | "defence" | "ranged" | "hitpoints";

/** A tick's experience from a player's attacks, which the client shows as XP drops. */
export interface XpGain {
  readonly tick: number;
  readonly player: Player;
  /** The damage the tick's hits deal, which the experience comes from. */
  readonly damage: number;
  /** The skills it trains, hitpoints last, in the order the client queues their drops. */
  readonly skills: readonly CombatSkill[];
  /** The npcs the tick's hits went to. */
  readonly targets: readonly CombatNpc[];
}

// a style's 4 experience per damage is shared by the skills it trains, and hitpoints gets a third of that on top
const XP_PER_DAMAGE = 4;
const HITPOINTS_XP_PER_DAMAGE = 4 / 3;

/** Returns the skills a style's hits train. The order of a controlled stance's three skills is unverified. */
export function trainedSkills({ type, stance }: WeaponStyle): CombatSkill[] {
  const trained: CombatSkill[] =
    type === "ranged"
      ? stance === "longrange"
        ? ["ranged", "defence"]
        : ["ranged"]
      : stance === "accurate"
        ? ["attack"]
        : stance === "aggressive"
          ? ["strength"]
          : stance === "defensive"
            ? ["defence"]
            : ["attack", "strength", "defence"];
  return [...trained, "hitpoints"];
}

/** Returns the experience a skill gets from the gain, before the client rounds the skill's total down. */
export function xpOf({ damage, skills }: XpGain, skill: CombatSkill): number {
  if (!skills.includes(skill)) {
    return 0;
  }
  return damage * (skill === "hitpoints" ? HITPOINTS_XP_PER_DAMAGE : XP_PER_DAMAGE / (skills.length - 1));
}

/**
 * Grants the experience of a hit as the attack is rolled, as the game does, merging it with the player's other hits
 * that tick. Hits that deal nothing grant nothing.
 */
export function gainXp(
  game: Game,
  player: Player,
  { npc, damage }: { readonly npc: CombatNpc; readonly damage: number },
  style: WeaponStyle,
): void {
  if (damage <= 0) {
    return;
  }
  const skills = trainedSkills(style);
  const last = game.xpGains.at(-1);
  if (last?.tick === game.ticks && last.player === player && last.skills.join() === skills.join()) {
    const targets = last.targets.includes(npc) ? last.targets : [...last.targets, npc];
    game.xpGains[game.xpGains.length - 1] = { ...last, damage: last.damage + damage, targets };
    return;
  }
  game.xpGains.push({ tick: game.ticks, player, damage, skills, targets: [npc] });
}
