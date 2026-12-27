// The items and stalls of the "ba-sim" module that scripts import.

/** @category Tiles and game terms */
export type Food = "crackers" | "tofu" | "worms";

/** @category Tiles and game terms */
export type PoisonFood = "poisoned-tofu" | "poisoned-worms" | "poisoned-meat";
/**
 * What the healer dispenser's Take options hand out.
 *
 * @category Tiles and game terms
 */
export type HealerStock = PoisonFood | "vial";

/**
 * An egg a collector carries and loads.
 *
 * @category Tiles and game terms
 */
export type EggItem = "red-egg" | "green-egg" | "blue-egg";

/**
 * The divine potions, which boost an attacker's levels.
 *
 * @category Tiles and game terms
 */
export type PotionKind = "divine-super-combat" | "divine-ranging";

/** @category Tiles and game terms */
export type ItemKind =
  | Food
  | PoisonFood
  | "horn"
  | "healer-horn"
  | "vial"
  | "vial-1"
  | "vial-2"
  | "vial-3"
  | "vial-4"
  | "logs"
  | "hammer"
  | EggItem
  | "bullet-arrow"
  | "field-arrow"
  | "blunt-arrow"
  | "barbed-arrow"
  | "attacker-horn"
  | "collector-horn"
  | "collection-bag"
  | WeaponKind
  | "void-ranger-helm"
  | "void-melee-helm"
  | "elite-void-top"
  | "elite-void-robe"
  | "void-knight-top"
  | "void-knight-robe"
  | "void-knight-gloves"
  | "ferocious-gloves"
  | "amulet-of-rancour"
  | "necklace-of-rupture"
  | "amulet-of-torture"
  | "necklace-of-anguish"
  | "amulet-of-fury"
  | "infernal-max-cape"
  | "fire-max-cape"
  | "dizanas-max-cape"
  | "avas-assembler"
  | "avernic-treads-max"
  | "primordial-boots"
  | "pegasian-boots"
  | "dragon-boots"
  | "ranger-boots"
  | "ultor-ring"
  | "venator-ring"
  | "archers-ring-i"
  | "berserker-ring-i"
  | "kebbit-claws"
  | "black-dhide-vambraces"
  | "tinderbox"
  | "jogre-bones"
  | "scrawled-note"
  | "translated-note"
  | "stone-tablet"
  | "locator-orb"
  | "achievement-cape"
  | "cooking-cape"
  | "smithing-cape"
  | "woodcutting-cape"
  | "strength-cape"
  | "herblore-cape"
  | "ranging-cape"
  | "magic-cape"
  | "crafting-cape"
  | "construction-cape"
  | "prayer-cape"
  | "agility-cape"
  | "mind-shield"
  | "elemental-shield"
  | "shrink-me-quick"
  | "nuffs-certificate"
  | "book-of-egg"
  | "commorb-v2"
  | "divine-super-combat-4"
  | "divine-super-combat-3"
  | "divine-super-combat-2"
  | "divine-super-combat-1"
  | "divine-ranging-4"
  | "divine-ranging-3"
  | "divine-ranging-2"
  | "divine-ranging-1"
  | "empty-vial"
  | "ba-scroll"
  | "explorers-ring-4"
  | "imcando-hammer"
  | "pet-rock";

/** @category Tiles and game terms */
export type EquipmentSlot =
  "head" | "cape" | "neck" | "weapon" | "body" | "shield" | "legs" | "hands" | "feet" | "ring" | "ammo";

/**
 * The attacker's weapons.
 *
 * @category Tiles and game terms
 */
export type WeaponKind =
  | "3rd-age-bow"
  | "venator-bow"
  | "dark-bow"
  | "magic-shortbow-i"
  | "dragon-claws"
  | "burning-claws"
  | "toxic-blowpipe"
  | "scorching-bow";

/**
 * A skillcape emote or other action that freezes the player. A scroller's stall delays the wave's spawns and calls.
 *
 * @category Tiles and game terms
 */
export type StallName =
  | "achievement-cape"
  | "cooking-cape"
  | "smithing-cape"
  | "woodcutting-cape"
  | "quest-cape"
  | "strength-cape"
  | "sailing-cape"
  | "herblore-cape"
  | "crafting-cape"
  | "fletching-cape"
  | "construction-cape"
  | "hunter-cape"
  | "fishing-cape"
  | "farming-cape"
  | "prayer-cape"
  | "runecrafting-cape"
  | "ranging-cape"
  | "banana-cape"
  | "defence-cape"
  | "max-cape"
  | "mining-cape"
  | "agility-cape"
  | "firemaking-cape"
  | "attack-cape"
  | "hitpoints-cape"
  | "slayer-cape"
  | "magic-cape"
  | "thieving-cape"
  | "mind-shield"
  | "elemental-shield"
  | "commorb"
  | "nuffs-study"
  | "shrink"
  | "book-of-egg"
  | "uri-emote"
  | "fetch-rock"
  | "stay-rock"
  | "stroke-rock"
  | "wrong-pin-2x"
  | "wrong-pin-3x";
