import type { Equipment } from "../../../sim/combat/equipment";
import { EQUIPMENT_SLOTS } from "../../../sim/combat/gear";
import type { GearKind, StallShield } from "../../../sim/items/items";
import type { ActionAnimation } from "../../../sim/player/appearance";
import { CAPE_STALLS } from "../../../sim/items/stall-items";
import type { ModelLoader } from "../models/cache-models";
import { LazyModels, type GearModel, type LoadState } from "../models/lazy-models";
import type { RigLoader, RigSpec } from "../models/rig/rig-loader";

/** The actions that play on a model of their own, dressed with what the action holds. */
export const BODY_ACTIONS = ["preach", "scan", "stroke", "stay", "fetch"] as const satisfies readonly ActionAnimation[];
export type BodyAction = (typeof BODY_ACTIONS)[number];

// the capes' emote graphics by the name in their files, where the max cape variants share the infernal max cape's
const CAPE_GRAPHICS: Readonly<Partial<Record<GearKind, string>>> = {
  "infernal-max-cape": "infernal-max",
  "fire-max-cape": "infernal-max",
  "dizanas-max-cape": "infernal-max",
  "achievement-cape": "achievement",
  "cooking-cape": "cooking",
  "smithing-cape": "smithing",
  "woodcutting-cape": "woodcutting",
  "strength-cape": "strength",
  "herblore-cape": "herblore",
  "ranging-cape": "ranging",
  "magic-cape": "magic",
  "crafting-cape": "crafting",
  "construction-cape": "construction",
  "prayer-cape": "prayer",
  "agility-cape": "agility",
};

// the graphics a shield's Wield shows
const SHIELD_GRAPHICS: Readonly<Record<StallShield, string>> = {
  "mind-shield": "shield-graphic-mind",
  "elemental-shield": "shield-graphic-elemental",
};

/**
 * Loads the attacker's models the first time each is worn, dressed from the cache export's rig in whatever they wear
 * and posed each frame as the client poses a merged model. Graphics (e.g. a cape emote's) load from their own files.
 */
export class AttackerLoadouts {
  private readonly models: LazyModels;
  private readonly rigs: LazyRigs;

  constructor(load: ModelLoader, loadRig: RigLoader) {
    this.models = new LazyModels(load);
    this.rigs = new LazyRigs(loadRig);
  }

  /** Returns the model of the worn gear, with its movement and attacks. */
  modelFor(equipment: Equipment): LoadState<GearModel> {
    if (emoteCape(equipment) !== null) {
      // so the emote shows from its first tick
      this.emoteFor(equipment);
      this.graphicFor(equipment);
    }
    return this.rigs.get({ worn: wornItems(equipment), use: "worn" });
  }

  /** Returns the model of the worn gear playing an action, with what it holds (e.g. the preached book). */
  actionFor(action: BodyAction, equipment: Equipment): LoadState<GearModel> {
    return this.rigs.get({ worn: wornItems(equipment), use: { action } });
  }

  /** Returns the model of the worn gear playing the worn cape's Skill Cape emote. */
  emoteFor(equipment: Equipment): LoadState<GearModel> {
    const cape = emoteCape(equipment);
    return cape === null ? null : this.rigs.get({ worn: wornItems(equipment), use: { emote: cape } });
  }

  /** Returns the worn cape's emote graphic. */
  graphicFor(equipment: Equipment): LoadState<GearModel> {
    const cape = emoteCape(equipment);
    const name = cape === null ? undefined : CAPE_GRAPHICS[cape];
    return name === undefined ? null : this.models.get([`cape-graphic-${name}`]);
  }

  /** Returns the graphic the shield's Wield shows. */
  shieldGraphic(shield: StallShield): LoadState<GearModel> {
    return this.models.get([SHIELD_GRAPHICS[shield]]);
  }
}

/** Loads each dressed model the first time the view asks for it. */
class LazyRigs {
  private readonly models = new Map<string, LoadState<GearModel>>();

  constructor(private readonly load: RigLoader) {}

  get(spec: RigSpec): LoadState<GearModel> {
    const { use } = spec;
    const key = [...spec.worn, use === "worn" ? use : "action" in use ? use.action : `${use.emote} emote`].join("+");
    if (!this.models.has(key)) {
      this.models.set(key, "loading");
      void this.load(spec).then((model) => this.models.set(key, model === null ? null : { key, model }));
    }
    return this.models.get(key)!;
  }
}

function wornItems(equipment: Equipment): GearKind[] {
  return EQUIPMENT_SLOTS.flatMap((slot) => equipment.get(slot)?.kind ?? []);
}

// the worn cape if it has a Skill Cape emote
function emoteCape(equipment: Equipment): GearKind | null {
  const cape = equipment.get("cape")?.kind;
  return cape !== undefined && CAPE_STALLS[cape] !== undefined ? cape : null;
}
