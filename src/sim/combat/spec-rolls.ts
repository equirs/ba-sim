import type { GearKind, ItemKind } from "../items/items";
import { boostingPotions } from "../items/potions";
import type { Player } from "../player/player";
import type { AttackStyle } from "../wave/calls";
import { Equipment } from "./equipment";
import { EQUIPMENT_SLOTS, GEAR } from "./gear";
import { combatLevels, meleeRolls, rangedRolls, snapshotRolls, type AttackRolls } from "./rolls";
import type { KillingSpec } from "./spec-odds";
import { calledStyleOf, WEAPONS } from "./weapons";

const RAPID = 1;

/** A spec the player could make after a switch: its weapon, the other items the switch wields, and the call. */
export interface PlannedSpec {
  readonly weapon: KillingSpec;
  readonly wield: readonly ItemKind[];
  readonly call: AttackStyle;
}

/**
 * Returns the spec's rolls once the player wears the weapon and the switch's items they hold, with the potion boosts
 * holding on the tick. Claws use the style that matches the call, and the magic shortbow Rapid.
 */
export function plannedSpecRolls(player: Player, tick: number, { weapon, wield, call }: PlannedSpec): AttackRolls {
  const equipment = switchedEquipment(player, [weapon, ...wield]);
  const levels = combatLevels(boostingPotions(player, tick));
  if (weapon !== "magic-shortbow-i") {
    const style = WEAPONS[weapon].styles.find((each) => each !== null && calledStyleOf(each.stance) === call)!;
    return meleeRolls(equipment.bonuses, style, equipment.voidSet, levels);
  }
  const normal = rangedRolls(equipment.bonuses, WEAPONS[weapon].styles[RAPID]!, equipment.voidSet, levels);
  const ammo = equipment.ammo;
  return snapshotRolls(normal, ammo === null ? 0 : (GEAR[ammo].bonuses?.rangedStrength ?? 0), levels.ranged);
}

// a copy of the worn gear with the items the player holds put on, in order
function switchedEquipment(player: Player, items: readonly ItemKind[]): Equipment {
  const equipment = new Equipment();
  for (const slot of EQUIPMENT_SLOTS) {
    const worn = player.equipment.get(slot);
    if (worn !== null) {
      equipment.wear(worn.kind, worn.quantity);
    }
  }
  const held = (kind: ItemKind): kind is GearKind =>
    kind in GEAR && (player.inventory.count(kind) > 0 || player.equipment.wears(kind));
  items.filter(held).forEach((kind) => equipment.wear(kind));
  return equipment;
}
