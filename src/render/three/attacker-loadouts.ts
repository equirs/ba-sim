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

/** A model the view loads on demand: null when the export has none, or "loading" until it arrives. */
export type LoadState<T> = T | "loading" | null;

/** A model of an attacker's gear, by the export files it merges. */
export interface GearModel {
  readonly key: string;
  readonly model: LoadedModel;
}

/**
 * Loads the attacker's models the first time each is worn. The cache export bakes every helm and weapon pair with the
 * rest of the attacker's gear, since animations pivot on the whole model, and each cape on its own. The view merges the
 * worn pair and cape into one model, as the client does. Other gear changes (e.g. a removed shield) don't show.
 */
export class AttackerLoadouts {
  private readonly models = new Map<string, LoadState<LoadedModel>>();

  constructor(private readonly load: ModelLoader) {}

  /** Returns the model of the worn helm, weapon and cape. */
  modelFor(equipment: Equipment): LoadState<GearModel> {
    const body = loadoutFile(equipment);
    if (body === null) {
      return null;
    }
    const cape = capeName(equipment);
    if (cape !== null) {
      // so the emote shows from its first tick
      this.emoteFor(equipment);
      this.graphicFor(equipment);
    }
    return this.model(cape === null ? [body] : [body, `cape-${cape}`]);
  }

  /** Returns the model of the worn helm and cape playing the cape's emote. */
  emoteFor(equipment: Equipment): LoadState<GearModel> {
    const helm = helmName(equipment);
    const cape = capeName(equipment);
    return helm === null || cape === null ? null : this.model([`cape-emote-${helm}-${cape}`]);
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

/** Returns the export's name for the helm and weapon worn, e.g. "attacker-ranger-dark-bow", or null without both. */
export function loadoutFile(equipment: Equipment): string | null {
  const helm = helmName(equipment);
  const weapon = equipment.weapon;
  return helm === null || weapon === null ? null : `attacker-${helm}-${weapon}`;
}

function helmName(equipment: Equipment): string | null {
  const helm = equipment.get("head");
  return (helm === null ? undefined : HELMS[helm.kind]) ?? null;
}

function capeName(equipment: Equipment): string | null {
  const cape = equipment.get("cape");
  return (cape === null ? undefined : CAPES[cape.kind]) ?? null;
}
