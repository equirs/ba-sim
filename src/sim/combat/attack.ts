import { record, subjectName } from "../log/wave-log";
import { ATTACK_STYLES, type AttackStyle } from "../wave/calls";
import type { CombatNpc } from "../penance/combat-npcs/combat-npc";
import type { Game } from "../game";
import type { Arrow, WeaponKind } from "../items/items";
import { boostingPotions } from "../items/potions";
import type { Player } from "../player/player";
import { BOUNCE_RANGE } from "../../ba-sim/mechanics";
import { chebyshev } from "../tile";
import { burningClawSpecDamage, maxBurningClawSpecDamage } from "./burning-claw-spec";
import { clawSpecDamage, maxClawSpecDamage } from "./claw-spec";
import { GEAR } from "./gear";
import { dealtDamage } from "./attack-hits";
import { gainXp } from "./xp";

import {
  combatLevels,
  meleeRolls,
  npcDefenceRoll,
  rangedRolls,
  rollDamage,
  rollsHit,
  snapshotRolls,
  type AttackRolls,
} from "./rolls";
import { attackSpeed, calledStyleOf, isRanged, styleOf, WEAPONS, type WeaponStyle } from "./weapons";

// a wrong-style attack splats the attacker for 2 a tick after it starts, before its hit lands
const WRONG_STYLE_RECOIL = 2;

const NO_AMMO = "There is no ammo left in your quiver.";
const NON_DEMON = "Scorching shackles won't work against a non-demon enemy.";
const NO_POWER = "You don't have enough power left.";
const DARK_BOW_SPEC_MIN = 5;

export const ARROW_CALLS: Record<Arrow, AttackStyle> = {
  "bullet-arrow": "controlled",
  "field-arrow": "accurate",
  "blunt-arrow": "aggressive",
  "barbed-arrow": "defensive",
};

/** One attack's choices, as the swing starts. */
interface Attack {
  readonly game: Game;
  readonly player: Player;
  readonly npc: CombatNpc;
  readonly weapon: WeaponKind;
  readonly style: WeaponStyle;
  readonly spec: boolean;
}

/** A hit of an attack, landing this many ticks after the player's delay. */
interface Swing {
  readonly npc: CombatNpc;
  readonly damage: number;
  readonly delay: number;
  readonly burns?: boolean;
}

/**
 * Attacks the npc with the weapon worn, specing if the bar is lit, and starts the weapon's cooldown. A bow without ammo
 * stops the attack instead. Hits on NPCs land a tick after the hit delay, since NPCs take their turns before players.
 */
export function attackNpc(game: Game, player: Player, npc: CombatNpc, weapon: WeaponKind): void {
  const ammo = player.equipment.ammo;
  const { ownAmmo } = WEAPONS[weapon];
  if (isRanged(weapon) && ownAmmo !== true && ammo === null) {
    game.message(NO_AMMO, player);
    player.interaction = null;
    return;
  }
  const style = styleOf(weapon, player.attackStyle);
  const attack = { game, player, npc, weapon, style, spec: useSpec(game, player, weapon) };
  const swings = ownAmmo === true ? throwDart(attack) : isRanged(weapon) ? shoot(attack) : slash(attack);
  const correct = answersCall(attack, ammo);
  for (const { npc: hit, damage, delay, burns } of swings) {
    const landsOn = game.ticks + delay + 1;
    game.attacks.add({ npc: hit, by: player, damage, correct, attackedOn: game.ticks, landsOn, burns: burns === true });
    const dealt = dealtDamage(game.options, { damage, correct });
    record(game, player, `attacks ${subjectName(game, hit)} for ${dealt}, landing on tick ${landsOn}`, "combat");
    gainXp(game, player, { npc: hit, damage: Math.min(dealt, hit.hitpoints) }, style);
  }
  if (!correct) {
    player.health.queue({ amount: WRONG_STYLE_RECOIL, landsOn: game.ticks + 1, style: "damage", combat: true });
  }
  player.attackReadyOn = game.ticks + attackSpeed(weapon, style);
  player.appearance.play(attack.spec ? "spec" : "attack", game.ticks);
}

// whether the attack is in the called style, which also tells the player what the call can still be. A dart matches no
// call, so it always counts as a wrong hit.
function answersCall({ game, player, weapon, style }: Attack, ammo: Arrow | null): boolean {
  if (WEAPONS[weapon].ownAmmo === true) {
    return false;
  }
  const answer = ammo !== null && isRanged(weapon) ? ARROW_CALLS[ammo] : calledStyleOf(style.stance)!;
  game.horns.tryOut(player, answer, game.attackCall, ATTACK_STYLES);
  return answer === game.attackCall;
}

/**
 * Uses the energy for a spec if the bar is lit, which unlights it. A spec only for demons, or one short of energy,
 * fails with a message and a normal attack that costs no energy.
 */
function useSpec(game: Game, player: Player, weapon: WeaponKind): boolean {
  const { specCost, specOnDemonsOnly } = WEAPONS[weapon];
  const { spec } = player;
  if (!spec.armed || specCost === null) {
    return false;
  }
  spec.armed = false;
  const failure = specOnDemonsOnly === true ? NON_DEMON : spec.energy < specCost ? NO_POWER : null;
  if (failure !== null) {
    game.message(failure, player);
    return false;
  }
  spec.drain(specCost, game.ticks);
  return true;
}

function shoot({ game, player, npc, weapon, style, spec }: Attack): Swing[] {
  const { equipment } = player;
  const arrow = equipment.ammo!;
  const levels = combatLevels(boostingPotions(player, game.ticks));
  const rolls = rangedRolls(equipment.bonuses, style, equipment.voidSet, levels);
  const distance = chebyshev(player.position, npc.position);
  const shot = { from: player.position, target: npc, distance, tick: game.ticks };
  // the venator's arrow takes a tick from any distance in its range
  const delay = weapon === "venator-bow" ? 1 : bowDelay(distance);
  if (weapon === "dark-bow") {
    const delays = [delay, darkBowSecondDelay(distance)].slice(0, equipment.useAmmo(2));
    game.shots.push({ ...shot, kind: "dark-bow", arrow, arrows: delays.length });
    return delays.map((arrowDelay) => ({ npc, damage: darkBowRoll(game, rolls, npc, spec), delay: arrowDelay }));
  }
  if (spec) {
    // both arrows land on the tick of a normal shot's hit
    const snapshot = snapshotRolls(rolls, GEAR[arrow].bonuses?.rangedStrength ?? 0, levels.ranged);
    const arrows = equipment.useAmmo(2);
    game.shots.push({ ...shot, kind: "msb-spec", arrows });
    return Array.from({ length: arrows }, () => ({ npc, damage: roll(game, snapshot, npc), delay }));
  }
  equipment.useAmmo(1);
  const primary = { npc, damage: roll(game, rolls, npc), delay };
  if (weapon !== "venator-bow") {
    game.shots.push({ ...shot, kind: "arrow", arrow });
    return [primary];
  }
  const bounce = { attackRoll: rolls.attackRoll, maxHit: Math.floor((rolls.maxHit * 2) / 3) };
  const targets = bounceTargets(game, npc);
  game.shots.push({ ...shot, kind: "venator", bounces: targets });
  // the first bounce lands with the hit, and the second a tick later
  return [
    primary,
    ...targets.map((target, i) => ({ npc: target, damage: roll(game, bounce, target), delay: delay + i })),
  ];
}

// the blowpipe's dart, whose damage never lands since it matches no call. Its spec lands a tick later from 4 or 5
// tiles.
function throwDart({ game, player, npc, spec }: Attack): Swing[] {
  const distance = chebyshev(player.position, npc.position);
  game.shots.push({ kind: "dart", from: player.position, target: npc, distance, tick: game.ticks });
  const delay = spec && (distance === 4 || distance === 5) ? 2 : 1 + Math.floor(distance / 6);
  return [{ npc, damage: 0, delay }];
}

function slash({ game, player, npc, weapon, style, spec }: Attack): Swing[] {
  const { equipment } = player;
  const rolls = meleeRolls(
    equipment.bonuses,
    style,
    equipment.voidSet,
    combatLevels(boostingPotions(player, game.ticks)),
  );
  if (!spec) {
    return [{ npc, damage: roll(game, rolls, npc), delay: 0 }];
  }
  if (weapon === "burning-claws") {
    return burningBarrage(game, rolls, npc);
  }
  // Slice and Dice lands two hits, then two more the tick after
  const damage =
    game.options.alwaysMaxHit === true
      ? maxClawSpecDamage(rolls.maxHit)
      : clawSpecDamage(game.attacks.rng, rolls.attackRoll, npcDefenceRoll(npc.defenceLevel), rolls.maxHit);
  return damage.map((hit, i) => ({ npc, damage: hit, delay: i < 2 ? 0 : 1 }));
}

// Burning barrage's three hits land together. With "Always max hit" each one burns.
function burningBarrage(game: Game, rolls: AttackRolls, npc: CombatNpc): Swing[] {
  const { rng } = game.attacks;
  const max = game.options.alwaysMaxHit === true;
  const { hits, burnChance } = max
    ? maxBurningClawSpecDamage(rolls.maxHit)
    : burningClawSpecDamage(rng, rolls.attackRoll, npcDefenceRoll(npc.defenceLevel), rolls.maxHit);
  return hits.map((damage) => ({ npc, damage, delay: 0, burns: burnChance > 0 && (max || rng.next() < burnChance) }));
}

/**
 * Rolls a dark bow arrow. Descent of Darkness raises the max hit by 30% and deals at least 5, even on a miss. When its
 * arrows land is unknown, so they keep a normal shot's delays.
 */
function darkBowRoll(game: Game, rolls: AttackRolls, npc: CombatNpc, spec: boolean): number {
  if (!spec) {
    return roll(game, rolls, npc);
  }
  const boosted = { attackRoll: rolls.attackRoll, maxHit: Math.floor((rolls.maxHit * 13) / 10) };
  return Math.max(DARK_BOW_SPEC_MIN, roll(game, boosted, npc));
}

// with "Always max hit", every hit lands for the max
function roll(game: Game, { attackRoll, maxHit }: AttackRolls, npc: CombatNpc): number {
  if (game.options.alwaysMaxHit === true) {
    return maxHit;
  }
  const { rng } = game.attacks;
  return rollsHit(rng, attackRoll, npcDefenceRoll(npc.defenceLevel)) ? rollDamage(rng, maxHit) : 0;
}

// the newest spawn in reach of the last target, twice. A spawn check's ranger counts as newer than its fighter
function bounceTargets(game: Game, from: CombatNpc): CombatNpc[] {
  const targets: CombatNpc[] = [];
  let last = from;
  for (let i = 0; i < 2; i++) {
    const near = [...game.combat.fighter.list, ...game.combat.ranger.list].filter(
      (npc) => npc !== last && !npc.dying && chebyshev(npc.position, last.position) <= BOUNCE_RANGE,
    );
    if (near.length === 0) {
      break;
    }
    // the rangers come last, so they win ties
    last = near.reduce((newest, npc) => (npc.spawnedOn >= newest.spawnedOn ? npc : newest));
    targets.push(last);
  }
  return targets;
}

/** Returns a bow's hit delay in ticks for the distance in tiles. */
export function bowDelay(distance: number): number {
  return 1 + Math.floor((3 + distance) / 6);
}

function darkBowSecondDelay(distance: number): number {
  return 1 + Math.floor((2 + distance) / 3);
}
