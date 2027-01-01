import { BufferGeometry } from "three";
import { describe, expect, it } from "vitest";
import { Equipment } from "../../../sim/combat/equipment";
import { PlayerLoadouts, type Outfit } from "./player-loadouts";
import type { LoadedModel } from "../models/cache-models";
import type { RigSpec } from "../models/rig/rig-loader";

const model: LoadedModel = { geometry: new BufferGeometry(), animations: undefined };

function worn(...kinds: Parameters<Equipment["wear"]>[0][]): Equipment {
  const equipment = new Equipment();
  kinds.forEach((kind) => equipment.wear(kind));
  return equipment;
}

const attacker = (equipment: Equipment): Outfit => ({ role: "attacker", equipment });

function loaded(): { loadouts: PlayerLoadouts; files: string[][]; rigs: RigSpec[] } {
  const files: string[][] = [];
  const rigs: RigSpec[] = [];
  const loadouts = new PlayerLoadouts(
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

describe("player loadouts", () => {
  it("dress the worn gear in slot order, loading the cape's emote and graphic too", async () => {
    const { loadouts, files, rigs } = loaded();
    const equipment = worn("void-melee-helm", "dark-bow", "cooking-cape", "necklace-of-rupture", "void-knight-top");
    expect(loadouts.modelFor(attacker(equipment))).toBe("loading");
    await Promise.resolve();
    const gear = ["void-melee-helm", "cooking-cape", "necklace-of-rupture", "dark-bow", "void-knight-top"];
    expect(loadouts.modelFor(attacker(equipment))).toEqual({ key: ["attacker", ...gear, "worn"].join("+"), model });
    expect(rigs).toEqual([
      { role: "attacker", worn: gear, use: { emote: "cooking-cape" } },
      { role: "attacker", worn: gear, use: "worn" },
    ]);
    expect(files).toEqual([["cape-graphic-cooking"]]);
  });

  it("dress any gear, even without a helm or body", async () => {
    const { loadouts, rigs } = loaded();
    loadouts.modelFor(attacker(worn("scorching-bow")));
    loadouts.modelFor(attacker(worn()));
    await Promise.resolve();
    expect(rigs).toEqual([
      { role: "attacker", worn: ["scorching-bow"], use: "worn" },
      { role: "attacker", worn: [], use: "worn" },
    ]);
  });

  it("dress an action with the worn gear, and load the shield's graphic", async () => {
    const { loadouts, files, rigs } = loaded();
    loadouts.actionFor("scan", attacker(worn("void-ranger-helm", "3rd-age-bow")));
    loadouts.shieldGraphic("elemental-shield");
    await Promise.resolve();
    expect(rigs).toEqual([{ role: "attacker", worn: ["void-ranger-helm", "3rd-age-bow"], use: { action: "scan" } }]);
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
    loadouts.modelFor(attacker(equipment));
    await Promise.resolve();
    expect(loadouts.emoteFor(attacker(equipment))).toBeNull();
    expect(rigs).toHaveLength(1);
  });

  it("put the hammer in the defender's hand", async () => {
    const { loadouts, rigs } = loaded();
    loadouts.modelFor({ role: "defender", equipment: worn(), holdsHammer: true });
    await Promise.resolve();
    expect(rigs).toEqual([{ role: "defender", worn: ["imcando-hammer"], use: "worn" }]);
  });
});
