import type { Equipment } from "../../sim/combat/equipment";
import type { GearKind, StallShield } from "../../sim/items";
import type { LoadedModel, ModelLoader } from "./cache-models";

// the helms the cache export dresses attackers in, by the name in its files
const HELMS: Readonly<Record<string, string>> = { "void-ranger-helm": "ranger", "void-melee-helm": "melee" };

// the capes the cache export has, by the name in its files
const CAPES: Readonly<Partial<Record<GearKind, string>>> = {
  "infernal-max-cape": "infernal-max",
  "cooking-cape": "cooking",
  "smithing-cape": "smithing",
  "woodcutting-cape": "woodcutting",
  "strength-cape": "strength",
  "herblore-cape": "herblore",
  "ranging-cape": "ranging",
};

// the bodies the cache export has without a weapon, by the name in its files
const SHIELDS: Readonly<Partial<Record<GearKind, string>>> = {
  "mind-shield": "mind-shield",
  "elemental-shield": "elemental-shield",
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
};

/** A model the view loads on demand: null when the export has none, or "loading" until it arrives. */
export type LoadState<T> = T | "loading" | null;

/** A model of an attacker's gear, by the export files it merges. */
export interface GearModel {
  readonly key: string;
  readonly model: LoadedModel;
}

/**
 * Loads the attacker's models the first time each is worn. The cache export splits the gear into parts that pose alike
 * whatever else is worn: the body by weapon or shield, the head by helm and neck, the neck and the cape. The view merges
 * the worn parts into one model, as the client does. Other gear changes (e.g. a removed glove) don't show.
 */
export class AttackerLoadouts {
  private readonly models = new Map<string, LoadState<LoadedModel>>();

  constructor(private readonly load: ModelLoader) {}

  /** Returns the model of the worn helm, weapon or shield, cape and neck. */
  modelFor(equipment: Equipment): LoadState<GearModel> {
    const helm = helmName(equipment);
    const body = bodyName(equipment);
    if (helm === null || body === null) {
      return null;
    }
    if (capeName(equipment) !== null) {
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
    const cape = capeName(equipment);
    const neck = neckName(equipment);
    const worn = neck === null ? helm : `${helm}-${neck}`;
    return helm === null || cape === null ? null : this.model([`cape-emote-${worn}-${cape}`]);
  }

  /** Returns the worn cape's emote graphic. */
  graphicFor(equipment: Equipment): LoadState<GearModel> {
    const cape = capeName(equipment);
    return cape === null ? null : this.model([`cape-graphic-${cape}`]);
  }

  /** Returns the graphic the shield's Wield shows. */
  shieldGraphic(shield: StallShield): LoadState<GearModel> {
    return this.model([SHIELD_GRAPHICS[shield]]);
  }

  private model(files: readonly string[]): LoadState<GearModel> {
    const key = files.join("+");
    if (!this.models.has(key)) {
      this.models.set(key, "loading");
      void this.load(files).then((model) => this.models.set(key, model));
    }
    const model = this.models.get(key)!;
    return model === null || model === "loading" ? model : { key, model };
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

function neckName(equipment: Equipment): string | null {
  const neck = equipment.get("neck");
  return (neck === null ? undefined : NECKS[neck.kind]) ?? null;
}
