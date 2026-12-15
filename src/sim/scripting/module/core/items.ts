// The items and stalls of the "ba-sim" module that scripts import.

export type Food = "crackers" | "tofu" | "worms";

export type PoisonFood = "poisoned-tofu" | "poisoned-worms" | "poisoned-meat";
/** What the healer dispenser's Take options hand out. */
export type HealerStock = PoisonFood | "vial";

/** An egg a collector carries and loads. */
export type EggItem = "red-egg" | "green-egg" | "blue-egg";

export type ItemKind =
  | Food
  | PoisonFood
  | "horn"
  | "healer-horn"
  | "vial"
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
  | "pet-rock";

export type EquipmentSlot =
  "head" | "cape" | "neck" | "weapon" | "body" | "shield" | "legs" | "hands" | "feet" | "ring" | "ammo";

/** The attacker's weapons. */
export type WeaponKind =
  "3rd-age-bow" | "venator-bow" | "dark-bow" | "magic-shortbow-i" | "dragon-claws" | "toxic-blowpipe" | "scorching-bow";

/** A skillcape emote or other action that freezes the player. A scroller's stall delays the wave's spawns and calls. */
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
  | "ranged-cape"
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
