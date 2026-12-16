import { BufferGeometry } from "three";
import { describe, expect, it } from "vitest";
import { Equipment } from "../../../sim/combat/equipment";
import { AttackerLoadouts } from "./attacker-loadouts";
import type { LoadedModel } from "../models/cache-models";
import type { RigSpec } from "../models/rig/rig-loader";

const model: LoadedModel = { geometry: new BufferGeometry(), animations: undefined };

function worn(...kinds: Parameters<Equipment["wear"]>[0][]): Equipment {
  const equipment = new Equipment();
  kinds.forEach((kind) => equipment.wear(kind));
  return equipment;
}

function loaded(): { loadouts: AttackerLoadouts; files: string[][]; rigs: RigSpec[] } {
  const files: string[][] = [];
  const rigs: RigSpec[] = [];
  const loadouts = new AttackerLoadouts(
    (names) => {
      files.push([...names]);
      return Promise.resolve(model);
    },
    (spec) => {
      rigs.push(spec);
      return Promise.resolve(model);
    },
  );
  return { loadouts, files, rigs };
}

describe("attacker loadouts", () => {
  it("dress the worn gear in slot order, loading the cape's emote and graphic too", async () => {
    const { loadouts, files, rigs } = loaded();
    const equipment = worn("void-melee-helm", "dark-bow", "cooking-cape", "necklace-of-rupture", "void-knight-top");
    expect(loadouts.modelFor(equipment)).toBe("loading");
    await Promise.resolve();
    const gear = ["void-melee-helm", "cooking-cape", "necklace-of-rupture", "dark-bow", "void-knight-top"];
    expect(loadouts.modelFor(equipment)).toEqual({ key: [...gear, "worn"].join("+"), model });
    expect(rigs).toEqual([
      { worn: gear, use: { emote: "cooking-cape" } },
      { worn: gear, use: "worn" },
    ]);
    expect(files).toEqual([["cape-graphic-cooking"]]);
  });

  it("dress any gear, even without a helm or body", async () => {
    const { loadouts, rigs } = loaded();
    loadouts.modelFor(worn("scorching-bow"));
    loadouts.modelFor(worn());
    await Promise.resolve();
    expect(rigs).toEqual([
      { worn: ["scorching-bow"], use: "worn" },
      { worn: [], use: "worn" },
    ]);
  });

  it("dress an action with the worn gear, and load the shield's graphic", async () => {
    const { loadouts, files, rigs } = loaded();
    loadouts.actionFor("scan", worn("void-ranger-helm", "3rd-age-bow"));
    loadouts.shieldGraphic("elemental-shield");
    await Promise.resolve();
    expect(rigs).toEqual([{ worn: ["void-ranger-helm", "3rd-age-bow"], use: { action: "scan" } }]);
    expect(files).toEqual([["shield-graphic-elemental"]]);
  });

  it("load the max cape's emote graphic for each max cape", async () => {
    const { loadouts, files } = loaded();
    loadouts.graphicFor(worn("fire-max-cape"));
    loadouts.graphicFor(worn("dizanas-max-cape"));
    loadouts.graphicFor(worn("magic-cape"));
    await Promise.resolve();
    expect(files).toEqual([["cape-graphic-infernal-max"], ["cape-graphic-magic"]]);
  });

  it("load no emote for a cape without one", async () => {
    const { loadouts, rigs } = loaded();
    const equipment = worn("void-ranger-helm", "dark-bow", "avas-assembler");
    loadouts.modelFor(equipment);
    await Promise.resolve();
    expect(loadouts.emoteFor(equipment)).toBeNull();
    expect(rigs).toHaveLength(1);
  });
});
