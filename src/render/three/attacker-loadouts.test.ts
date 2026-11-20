import { BufferGeometry } from "three";
import { describe, expect, it } from "vitest";
import { Equipment } from "../../sim/combat/equipment";
import { AttackerLoadouts } from "./attacker-loadouts";
import type { LoadedModel } from "./cache-models";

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
    return Promise.resolve(files[0] === "attacker-ranger-scorching-bow" ? null : model);
  });
  return { loadouts, loads };
}

describe("attacker loadouts", () => {
  it("merge the helm and weapon's body with the worn cape, loading the cape's emote and graphic too", async () => {
    const { loadouts, loads } = loaded();
    const equipment = worn("void-melee-helm", "dark-bow", "cooking-cape");
    expect(loadouts.modelFor(equipment)).toBe("loading");
    await Promise.resolve();
    expect(loadouts.modelFor(equipment)).toEqual({ key: "attacker-melee-dark-bow+cape-cooking", model });
    expect(loads).toEqual([
      ["cape-emote-melee-cooking"],
      ["cape-graphic-cooking"],
      ["attacker-melee-dark-bow", "cape-cooking"],
    ]);
  });

  it("load a loadout without a cape alone, and have no emote for it", async () => {
    const { loadouts, loads } = loaded();
    const equipment = worn("void-ranger-helm", "venator-bow");
    loadouts.modelFor(equipment);
    await Promise.resolve();
    expect(loadouts.modelFor(equipment)).toEqual({ key: "attacker-ranger-venator-bow", model });
    expect(loadouts.emoteFor(equipment)).toBeNull();
    expect(loads).toEqual([["attacker-ranger-venator-bow"]]);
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
