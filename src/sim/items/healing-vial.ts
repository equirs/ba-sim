import type { Game } from "../game";
import { record, subjectName } from "../log/wave-log";
import { HEALER_SPRING } from "../map/scenery";
import type { Player } from "../player/player";
import { roleLevel } from "../player/role-level";
import { NOTHING_INTERESTING } from "../commands/interactions";
import { refusesRole } from "../commands/role-refusal";
import { isVial, VIALS, type Vial } from "./items";

// hitpoints a dose heals, from healer level 1 to 5
const DOSE_HEALS = [10, 15, 20, 25, 35] as const;
// the horn sets the heal, so a healer who alched it heals this much at any level
const HORNLESS_HEAL = 10;

export function holdsVial(player: Player): boolean {
  return player.inventory.slots.some((item) => item !== null && isVial(item));
}

/** A use of the healer spring, by its option or by using a vial on it. */
export type SpringUse = "Drink-from" | "Take-from" | "use-vial";

/** Starts using the spring, which takes a tick and which only healers can. */
export function startSpring(game: Game, player: Player, use: SpringUse): void {
  if (!refusesRole(game, player, "healer", HEALER_SPRING)) {
    player.activity = { kind: "spring", use, finishesOn: game.ticks + 1 };
  }
}

/** Finishes using the spring: Drink-from heals the healer and cures poison, and the others fill their vial. */
export function finishSpring(game: Game, player: Player, use: SpringUse): void {
  if (use === "Drink-from") {
    player.appearance.play("drink-spring", game.ticks);
    // the level, plus a tenth of the player's hitpoints for each level
    const level = roleLevel(game.options, "healer");
    heal(game, player, player, level + Math.floor((player.health.maxHitpoints * level) / 10));
  } else {
    fillVial(game, player, use);
  }
}

function fillVial(game: Game, player: Player, use: SpringUse): void {
  const full = VIALS.at(-1)!;
  const slot = player.inventory.slots.findIndex((item) => item !== null && isVial(item));
  const vial = player.inventory.slots[slot];
  if (vial === undefined) {
    game.message(NOTHING_INTERESTING, player);
    return;
  }
  if (vial !== full) {
    player.inventory.put(slot, full);
    record(game, player, "fills the healing vial", "item");
  } else if (use === "use-vial") {
    game.message("That vial is already full.", player);
    return;
  }
  player.appearance.play("fill-vial", game.ticks);
  // Take-from says so for a full vial too
  game.message(use === "use-vial" ? "You filled the vial." : "Your vial has been filled.", player);
}

/** Uses a dose of the vial on a teammate, which heals them and cures poison. A teammate at full health takes none. */
export function healWithVial(game: Game, healer: Player, vial: Vial, target: Player): void {
  const { health } = target;
  const doses = VIALS.indexOf(vial);
  if (doses === 0) {
    game.message("Nothing happened; the vial is empty.", healer);
  } else if (health.dead) {
    game.message(NOTHING_INTERESTING, healer);
  } else if (health.hitpoints >= health.maxHitpoints) {
    game.message("That player's hitpoints are full.", healer);
  } else {
    healer.inventory.put(healer.inventory.slots.indexOf(vial), VIALS[doses - 1]!);
    healer.appearance.play("use-vial", game.ticks);
    const hasHorn = healer.inventory.count("healer-horn") > 0;
    const amount = hasHorn ? DOSE_HEALS[roleLevel(game.options, "healer") - 1]! : HORNLESS_HEAL;
    game.message(`You healed ${heal(game, healer, target, amount)} hitpoints.`, healer);
  }
}

// heals the target, cures their poison and returns the hitpoints healed
function heal(game: Game, healer: Player, target: Player, amount: number): number {
  const healed = target.health.heal(amount);
  target.health.poison.cure();
  const name = healer === target ? "themself" : subjectName(game, target);
  record(game, healer, `heals ${name} for ${healed}`, "item");
  return healed;
}
