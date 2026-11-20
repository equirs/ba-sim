import type { Equipment } from "../../sim/combat/equipment";
import type { GearKind } from "../../sim/items";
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
 * whatever else is worn: the body by weapon, the head by helm and neck, the neck and the cape. The view merges the worn
 * parts into one model, as the client does. Other gear changes (e.g. a removed shield) don't show.
 */
export class AttackerLoadouts {
  private readonly models = new Map<string, LoadState<LoadedModel>>();

  constructor(private readonly load: ModelLoader) {}

  /** Returns the model of the worn helm, weapon, cape and neck. */
  modelFor(equipment: Equipment): LoadState<GearModel> {
    const helm = helmName(equipment);
    const weapon = equipment.weapon;
    if (helm === null || weapon === null) {
      return null;
    }
    const cape = capeName(equipment);
    const neck = neckName(equipment);
    if (cape !== null) {
      // so the emote shows from its first tick
      this.emoteFor(equipment);
      this.graphicFor(equipment);
    }
    const head = neck === null ? `head-${helm}` : `head-${helm}-${neck}`;
    const extras = [cape === null ? null : `cape-${cape}`, neck === null ? null : `neck-${neck}`];
    return this.model([`attacker-${weapon}`, head, ...extras.filter((file) => file !== null)]);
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

function helmName(equipment: Equipment): string | null {
  const helm = equipment.get("head");
  return (helm === null ? undefined : HELMS[helm.kind]) ?? null;
}

function capeName(equipment: Equipment): string | null {
  const cape = equipment.get("cape");
  return (cape === null ? undefined : CAPES[cape.kind]) ?? null;
}

function neckName(equipment: Equipment): string | null {
  const neck = equipment.get("neck");
  return (neck === null ? undefined : NECKS[neck.kind]) ?? null;
}
