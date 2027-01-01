import type { Role } from "../../../../sim/game";
import type { LoadedModel } from "../cache-models";
import type { Clip, ClipName } from "../model-animations";
import type { ExportedModel } from "../model-merge";
import { rigClips } from "./rig-clips";
import type { ClipTable, ExportedRig, RigItem, RigManifest, RigSequences } from "./rig-data";
import { dress, mergeRigs, type WornPart } from "./rig-merge";

const APPEARANCE_SLOTS = 12;
const WEAPON_SLOT = 3;
const SHIELD_SLOT = 5;
const ITEM_OFFSET = 512;

/** What a dressed model plays: the worn gear's movement and attacks, an action (e.g. "scan") or a cape's emote. */
export type RigUse = "worn" | { readonly action: ClipName } | { readonly emote: string };

/** A player dressed in the worn items, by item name, for one use. */
export interface RigSpec {
  readonly role: Role;
  readonly worn: readonly string[];
  readonly use: RigUse;
}

/** Loads a dressed model, or null when the export has no rig. */
export type RigLoader = (spec: RigSpec) => Promise<LoadedModel | null>;

/** Builds a loaded model from a merged model's rest pose and its clips. */
export type RigBuilder = (model: ExportedModel, clips: Partial<Record<ClipName, Clip>>) => Promise<LoadedModel>;

/**
 * Returns a loader that dresses players from the rig files and poses each clip as the client does, for any gear. It
 * reads the manifest and the sequences once, and each part file the first time a model wears it.
 */
export function rigLoader(fetchFile: <T>(file: string) => Promise<T | null>, build: RigBuilder): RigLoader {
  const manifest = fetchFile<RigManifest>("rig-manifest");
  const sequences = fetchFile<RigSequences>("rig-sequences");
  const files = new Map<string, Promise<ExportedRig | null>>();
  const rig = (file: string) => {
    let loaded = files.get(file);
    if (loaded === undefined) {
      loaded = fetchFile<ExportedRig>(file);
      files.set(file, loaded);
    }
    return loaded;
  };
  return async (spec) => {
    const [rigs, played] = await Promise.all([manifest, sequences]);
    if (rigs === null || played === null) {
      return null;
    }
    const { table, hands } = clipsFor(rigs, played, spec);
    const items = [rigs.roles[spec.role], ...spec.worn.flatMap((name) => rigs.items[name] ?? [])];
    const [worn, kits, held] = await Promise.all([
      Promise.all(items.filter((item) => item.slot < APPEARANCE_SLOTS).map((item) => wornPart(item, rig))),
      Promise.all(Object.entries(rigs.kits).map(async ([slot, file]) => [Number(slot), await rig(file)] as const)),
      heldParts(rigs, hands, rig),
    ]);
    if (worn.includes(null) || kits.some(([, kit]) => kit === null) || held === null) {
      return null;
    }
    const merged = mergeRigs(dress(worn as WornPart[], new Map(kits as [number, ExportedRig][]), held));
    return build(merged.model, rigClips(merged, table, played));
  };
}

// what the hands hold: the item each sequence hand names, an empty hand for 0, or what is worn for -1
interface Hands {
  readonly right: number;
  readonly left: number;
}

// the clips the use plays, and what its sequence holds
function clipsFor(rigs: RigManifest, played: RigSequences, { worn, use }: RigSpec): { table: ClipTable; hands: Hands } {
  const { clips } = rigs;
  const weapon = worn.find((name) => clips.attacks[name] !== undefined);
  const hit = worn.map((name) => clips.hits[name]).find((id) => id !== undefined);
  const base: ClipTable = { ...clips.base, ...(hit === undefined ? {} : { hit }) };
  if (weapon === "venator-bow") {
    clips.sidesteps.forEach((name) => delete base[name]);
    Object.assign(base, clips.venator);
  }
  if (use === "worn") {
    return { table: { ...base, ...(weapon === undefined ? clips.unarmed : clips.attacks[weapon]) }, hands: NO_HANDS };
  }
  const [name, id] = "action" in use ? [use.action, clips.actions[use.action]] : ["skillcape", clips.capes[use.emote]];
  const sequence = id === undefined ? undefined : played.sequences[id];
  const table: ClipTable = id === undefined ? {} : { ...base, [name]: id };
  return { table, hands: sequence === undefined ? NO_HANDS : { right: sequence.rightHand, left: sequence.leftHand } };
}

const NO_HANDS: Hands = { right: -1, left: -1 };

async function wornPart(item: RigItem, rig: (file: string) => Promise<ExportedRig | null>): Promise<WornPart | null> {
  const loaded = await rig(item.file);
  return loaded === null ? null : { slot: item.slot, hides: item.hides, rig: loaded };
}

// the parts a sequence puts in the hands, by slot, with null for an emptied hand
async function heldParts(
  rigs: RigManifest,
  hands: Hands,
  rig: (file: string) => Promise<ExportedRig | null>,
): Promise<Map<number, ExportedRig | null> | null> {
  const held = new Map<number, ExportedRig | null>();
  for (const [slot, hand] of [
    [WEAPON_SLOT, hands.right],
    [SHIELD_SLOT, hands.left],
  ] as const) {
    if (hand >= ITEM_OFFSET) {
      const file = rigs.held[hand - ITEM_OFFSET];
      const part = file === undefined ? null : await rig(file);
      if (part === null) {
        return null;
      }
      held.set(slot, part);
    } else if (hand === 0) {
      held.set(slot, null);
    }
  }
  return held;
}
