import type { Equipment } from "../../../sim/combat/equipment";
import type { GearKind, StallShield } from "../../../sim/items/items";
import { CAPE_STALLS } from "../../../sim/items/stall-items";
import type { ModelLoader } from "../models/cache-models";
import { LazyModels, type GearModel, type LoadState } from "../models/lazy-models";

// the helms the cache export dresses attackers in, by the name in its files
const HELMS: Readonly<Record<string, string>> = { "void-ranger-helm": "ranger", "void-melee-helm": "melee" };

// the capes the cache export has, by the name in its files
const CAPES: Readonly<Partial<Record<GearKind, string>>> = {
  "infernal-max-cape": "infernal-max",
  "fire-max-cape": "fire-max",
  "dizanas-max-cape": "dizana-max",
  "achievement-cape": "achievement",
  "cooking-cape": "cooking",
  "smithing-cape": "smithing",
  "woodcutting-cape": "woodcutting",
  "strength-cape": "strength",
  "herblore-cape": "herblore",
  "ranging-cape": "ranging",
  "magic-cape": "magic",
  "avas-assembler": "avas-assembler",
};

// the max cape variants share the max cape's emote graphic, which the export names after the infernal max cape
const CAPE_GRAPHICS: Readonly<Record<string, string>> = { "fire-max": "infernal-max", "dizana-max": "infernal-max" };

// the bodies the cache export has without a weapon, by the name in its files. The Book of Egg's is also its preach body
const SHIELDS: Readonly<Partial<Record<GearKind, string>>> = {
  "mind-shield": "mind-shield",
  "elemental-shield": "elemental-shield",
  "book-of-egg": "book-of-egg",
};

// the graphics a shield's Wield shows
const SHIELD_GRAPHICS: Readonly<Record<StallShield, string>> = {
  "mind-shield": "shield-graphic-mind",
  "elemental-shield": "shield-graphic-elemental",
};

// the necks the cache export has, by the name in its files
const NECKS: Readonly<Partial<Record<GearKind, string>>> = {
  "amulet-of-rancour": "rancour",
  "necklace-of-rupture": "rupture",
  "amulet-of-torture": "torture",
  "necklace-of-anguish": "anguish",
  "amulet-of-fury": "fury",
};

/**
 * Loads the attacker's models the first time each is worn. The cache export splits the gear into parts that pose alike
 * whatever else is worn: the body by weapon or shield, the head by helm and neck, the neck and the cape. The view merges
 * the worn parts into one model, as the client does. Other gear changes (e.g. a removed glove) don't show.
 */
export class AttackerLoadouts {
  private readonly models: LazyModels;

  constructor(load: ModelLoader) {
    this.models = new LazyModels(load);
  }

  /** Returns the model of the worn helm, weapon or shield, cape and neck. */
  modelFor(equipment: Equipment): LoadState<GearModel> {
    const helm = helmName(equipment);
    const body = bodyName(equipment);
    if (helm === null || body === null) {
      return null;
    }
    if (emoteCapeName(equipment) !== null) {
      // so the emote shows from its first tick
      this.emoteFor(equipment);
      this.graphicFor(equipment);
    }
    return this.model([`attacker-${body}`, ...wornParts(helm, equipment)]);
  }

  /** Returns the model of the worn helm, neck and cape preaching from the Book of Egg, whose body holds the book. */
  preachFor(equipment: Equipment): LoadState<GearModel> {
    const helm = helmName(equipment);
    return helm === null ? null : this.model(["attacker-book-of-egg", ...wornParts(helm, equipment)]);
  }

  /** Returns the model of the worn helm, neck and cape playing the cape's emote. */
  emoteFor(equipment: Equipment): LoadState<GearModel> {
    const helm = helmName(equipment);
    const cape = emoteCapeName(equipment);
    const neck = neckName(equipment);
    const worn = neck === null ? helm : `${helm}-${neck}`;
    return helm === null || cape === null ? null : this.model([`cape-emote-${worn}-${cape}`]);
  }

  /** Returns the worn cape's emote graphic. */
  graphicFor(equipment: Equipment): LoadState<GearModel> {
    const cape = emoteCapeName(equipment);
    return cape === null ? null : this.model([`cape-graphic-${CAPE_GRAPHICS[cape] ?? cape}`]);
  }

  /** Returns the graphic the shield's Wield shows. */
  shieldGraphic(shield: StallShield): LoadState<GearModel> {
    return this.model([SHIELD_GRAPHICS[shield]]);
  }

  private model(files: readonly string[]): LoadState<GearModel> {
    return this.models.get(files);
  }
}

// the head, cape and neck files of the worn gear
function wornParts(helm: string, equipment: Equipment): string[] {
  const cape = capeName(equipment);
  const neck = neckName(equipment);
  const head = neck === null ? `head-${helm}` : `head-${helm}-${neck}`;
  const extras = [cape === null ? null : `cape-${cape}`, neck === null ? null : `neck-${neck}`];
  return [head, ...extras.filter((file) => file !== null)];
}

function helmName(equipment: Equipment): string | null {
  const helm = equipment.get("head");
  return (helm === null ? undefined : HELMS[helm.kind]) ?? null;
}

// the worn weapon, else the worn shield, else "unarmed"
function bodyName(equipment: Equipment): string | null {
  const weapon = equipment.weapon;
  if (weapon !== null) {
    return weapon;
  }
  const shield = equipment.get("shield");
  return shield === null ? "unarmed" : (SHIELDS[shield.kind] ?? null);
}

function capeName(equipment: Equipment): string | null {
  const cape = equipment.get("cape");
  return (cape === null ? undefined : CAPES[cape.kind]) ?? null;
}

// the worn cape's name if it has a Skill Cape emote
function emoteCapeName(equipment: Equipment): string | null {
  const cape = equipment.get("cape");
  return cape !== null && CAPE_STALLS[cape.kind] !== undefined ? capeName(equipment) : null;
}

function neckName(equipment: Equipment): string | null {
  const neck = equipment.get("neck");
  return (neck === null ? undefined : NECKS[neck.kind]) ?? null;
}
