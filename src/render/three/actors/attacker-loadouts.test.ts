import { BufferGeometry } from "three";
import { describe, expect, it } from "vitest";
import { Equipment } from "../../../sim/combat/equipment";
import { AttackerLoadouts } from "./attacker-loadouts";
import type { LoadedModel } from "../models/cache-models";

const model: LoadedModel = { geometry: new BufferGeometry(), animations: undefined };

function worn(...kinds: Parameters<Equipment["wear"]>[0][]): Equipment {
  const equipment = new Equipment();
  kinds.forEach((kind) => equipment.wear(kind));
  return equipment;
}

function loaded(): { loadouts: AttackerLoadouts; loads: string[][] } {
  const loads: string[][] = [];
  const loadouts = new AttackerLoadouts((files) => {
    loads.push([...files]);
    return Promise.resolve(files[0] === "attacker-scorching-bow" ? null : model);
  });
  return { loadouts, loads };
}

describe("attacker loadouts", () => {
  it("merge the weapon's body, the head for the helm and neck, the cape and the neck, loading the emote too", async () => {
    const { loadouts, loads } = loaded();
    const equipment = worn("void-melee-helm", "dark-bow", "cooking-cape", "necklace-of-rupture");
    expect(loadouts.modelFor(equipment)).toBe("loading");
    await Promise.resolve();
    const key = "attacker-dark-bow+head-melee-rupture+cape-cooking+neck-rupture";
    expect(loadouts.modelFor(equipment)).toEqual({ key, model });
    expect(loads).toEqual([
      ["cape-emote-melee-rupture-cooking"],
      ["cape-graphic-cooking"],
      ["attacker-dark-bow", "head-melee-rupture", "cape-cooking", "neck-rupture"],
    ]);
  });

  it("load a loadout without a cape or neck as the body and bare head, with no emote", async () => {
    const { loadouts, loads } = loaded();
    const equipment = worn("void-ranger-helm", "venator-bow");
    loadouts.modelFor(equipment);
    await Promise.resolve();
    expect(loadouts.modelFor(equipment)).toEqual({ key: "attacker-venator-bow+head-ranger", model });
    expect(loadouts.emoteFor(equipment)).toBeNull();
    expect(loads).toEqual([["attacker-venator-bow", "head-ranger"]]);
  });

  it("load a shield's body or the unarmed one without a weapon, and the shield's graphic", async () => {
    const { loadouts, loads } = loaded();
    loadouts.modelFor(worn("void-ranger-helm", "mind-shield"));
    loadouts.modelFor(worn("void-ranger-helm"));
    loadouts.modelFor(worn("void-ranger-helm", "book-of-egg"));
    loadouts.shieldGraphic("elemental-shield");
    await Promise.resolve();
    expect(loads).toEqual([
      ["attacker-mind-shield", "head-ranger"],
      ["attacker-unarmed", "head-ranger"],
      ["attacker-book-of-egg", "head-ranger"],
      ["shield-graphic-elemental"],
    ]);
  });

  it("load the max cape's emote graphic for each max cape", async () => {
    const { loadouts, loads } = loaded();
    loadouts.graphicFor(worn("fire-max-cape"));
    loadouts.graphicFor(worn("dizanas-max-cape"));
    loadouts.graphicFor(worn("magic-cape"));
    await Promise.resolve();
    expect(loads).toEqual([["cape-graphic-infernal-max"], ["cape-graphic-magic"]]);
  });

  it("load no emote for a cape without one", async () => {
    const { loadouts, loads } = loaded();
    const equipment = worn("void-ranger-helm", "dark-bow", "avas-assembler", "amulet-of-fury");
    loadouts.modelFor(equipment);
    await Promise.resolve();
    expect(loadouts.emoteFor(equipment)).toBeNull();
    expect(loads).toEqual([["attacker-dark-bow", "head-ranger-fury", "cape-avas-assembler", "neck-fury"]]);
  });

  it("have none for gear the export lacks", async () => {
    const { loadouts } = loaded();
    const equipment = worn("void-ranger-helm", "scorching-bow");
    loadouts.modelFor(equipment);
    await Promise.resolve();
    expect(loadouts.modelFor(equipment)).toBeNull();
    expect(loadouts.modelFor(worn("dark-bow"))).toBeNull();
  });
});
