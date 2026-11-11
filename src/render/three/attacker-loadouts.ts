import type { Equipment } from "../../sim/combat/equipment";
import type { LoadedModel, ModelLoader } from "./cache-models";

// the helms the cache export dresses attackers in, by the name in its files
const HELMS: Readonly<Record<string, string>> = { "void-ranger-helm": "ranger", "void-melee-helm": "melee" };

/**
 * Loads the attacker's loadout models the first time each is worn. The cache export bakes every helm and weapon pair
 * with the rest of the attacker's gear, since animations pivot on the whole model. Other gear changes (e.g. a removed
 * cape) don't show.
 */
export class AttackerLoadouts {
  private readonly models = new Map<string, LoadedModel | null>();

  constructor(private readonly load: ModelLoader) {}

  /** Returns the loadout's file name and model, or null while it loads or when no export matches the gear. */
  modelFor(equipment: Equipment): { readonly file: string; readonly model: LoadedModel } | null {
    const file = loadoutFile(equipment);
    if (file === null) {
      return null;
    }
    if (!this.models.has(file)) {
      this.models.set(file, null);
      void this.load(file).then((model) => this.models.set(file, model));
    }
    const model = this.models.get(file) ?? null;
    return model === null ? null : { file, model };
  }
}

/** Returns the export's name for the helm and weapon worn, e.g. "attacker-ranger-dark-bow", or null without both. */
export function loadoutFile(equipment: Equipment): string | null {
  const helm = equipment.get("head");
  const weapon = equipment.weapon;
  const helmName = helm === null ? undefined : HELMS[helm.kind];
  return helmName === undefined || weapon === null ? null : `attacker-${helmName}-${weapon}`;
}
