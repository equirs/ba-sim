import { describe, expect, it } from "vitest";
import { Player } from "../player/player";
import { defaultLoadout } from "../player/attacker-loadout";
import { addStartingItems } from "../player/starting-items";
import { tile } from "../tile";
import { combatLevels, meleeRolls, rangedRolls, snapshotRolls } from "./rolls";
import { styleOf } from "./weapons";

const UNPOTTED = combatLevels(new Set());
const POTTED = combatLevels(new Set(["divine-super-combat", "divine-ranging"]));

// the main's kit, which wears the infernal max cape and ultor ring with the ranged gear
function attacker(): Player {
  const player = new Player(tile(0, 0));
  addStartingItems(player, "attacker", defaultLoadout("main"));
  player.equipment.wear("bullet-arrow", 300);
  return player;
}

describe("attack rolls", () => {
  it("give the 3rd age bow on rapid in elite void with the necklace of rupture a max hit of 38", () => {
    const { equipment } = attacker();
    const rolls = rangedRolls(equipment.bonuses, styleOf("3rd-age-bow", 1), equipment.voidSet, UNPOTTED);
    expect(equipment.voidSet).toEqual({ style: "ranged", elite: true });
    expect(rolls).toEqual({ attackRoll: 117 * (162 + 64), maxHit: 38 });
  });

  it("give regular void, or one elite piece short, 10% ranged damage instead of 12.5%", () => {
    const { equipment } = attacker();
    equipment.wear("void-knight-robe");
    expect(equipment.voidSet).toEqual({ style: "ranged", elite: false });
    expect(rangedRolls(equipment.bonuses, styleOf("3rd-age-bow", 1), equipment.voidSet, UNPOTTED).maxHit).toBe(37);
    equipment.wear("void-knight-top");
    expect(equipment.voidSet).toEqual({ style: "ranged", elite: false });
  });

  it("give claws on slash in void melee with the amulet of rancour a max hit of 30", () => {
    const { equipment } = attacker();
    equipment.wear("void-melee-helm");
    equipment.wear("dragon-claws");
    equipment.wear("amulet-of-rancour");
    const rolls = meleeRolls(equipment.bonuses, styleOf("dragon-claws", 1), equipment.voidSet, UNPOTTED);
    expect(equipment.voidSet).toEqual({ style: "melee", elite: true });
    expect(rolls.maxHit).toBe(30);
  });

  it("add Dizana's arrow bonuses for bows shooting arrows, but not for the blowpipe", () => {
    const { equipment } = attacker();
    equipment.wear("dizanas-max-cape");
    const bow = equipment.bonuses;
    equipment.wear("toxic-blowpipe");
    const blowpipe = equipment.bonuses;
    // the 3rd age bow has +80 ranged and the blowpipe +30 ranged and +20 ranged strength
    expect(bow.ranged - blowpipe.ranged).toBe(80 - 30 + 10);
    expect(bow.rangedStrength - blowpipe.rangedStrength).toBe(-20 + 1);
  });

  it("give Snapshot a max hit from the level and the arrows alone", () => {
    expect(snapshotRolls({ attackRoll: 700, maxHit: 36 }, 125, 99)).toEqual({ attackRoll: 1000, maxHit: 32 });
  });

  it("boost the levels with divine super combat and divine ranging", () => {
    expect(POTTED).toEqual({ attack: 118, strength: 118, defence: 118, ranged: 112 });
    const { equipment } = attacker();
    const potted = rangedRolls(equipment.bonuses, styleOf("3rd-age-bow", 1), equipment.voidSet, POTTED);
    expect(potted.maxHit).toBe(42);
  });
});
