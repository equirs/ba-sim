import { describe, expect, it } from "vitest";
import { defaultLoadout, loadoutItems, requiredItems } from "../../sim/player/attacker-loadout";
import { DEFAULT_CONDITIONS, formatConditions, parseConditions } from "./default-conditions";
import { LOADOUT_ITEM_IDS, packLoadouts, unpackLoadouts } from "./loadout-ids";

const LOADOUTS = { main: defaultLoadout("main"), second: defaultLoadout("second") };

describe("loadout ids", () => {
  it("give every item a loadout can hold its own id", () => {
    const kinds = new Set(
      (["main", "second"] as const).flatMap((seat) => [...requiredItems(seat), ...loadoutItems(seat)]),
    );
    const ids = [...kinds].map((kind) => LOADOUT_ITEM_IDS[kind]);
    expect([...kinds].filter((kind) => LOADOUT_ITEM_IDS[kind] === undefined)).toEqual([]);
    expect(new Set(ids).size).toBe(kinds.size);
  });

  it("pack loadouts that unpack the same, with 0 for empty slots", () => {
    const packed = packLoadouts(LOADOUTS);
    expect(packed.main!.inventory.slice(7, 11)).toEqual([19511, 0, 0, 22081]);
    expect(unpackLoadouts(packed)).toEqual(LOADOUTS);
  });

  it("leave out the empty slots at the end", () => {
    const main = { worn: [], inventory: [...LOADOUTS.main.inventory.slice(0, 20), ...Array<null>(8).fill(null)] };
    expect(packLoadouts({ main }).main!.inventory).toHaveLength(20);
    expect(unpackLoadouts(packLoadouts({ main }))).toEqual({ main });
  });

  it("read loadouts with item names, and leave a slot with an unknown id empty", () => {
    expect(unpackLoadouts(LOADOUTS)).toEqual(LOADOUTS);
    const { second } = unpackLoadouts({ second: { worn: [], inventory: [10520, 1, 11235] } });
    expect(second!.inventory.slice(0, 3)).toEqual(["attacker-horn", null, "dark-bow"]);
    expect(unpackLoadouts("text")).toEqual({});
  });

  it("carry changed loadouts through exported conditions", () => {
    const text = formatConditions({ ...DEFAULT_CONDITIONS, wave: 7, seed: 1, attackerLoadouts: LOADOUTS });
    expect(Object.keys(JSON.parse(text))).toEqual(["wave", "seed", "attackerLoadouts"]);
    expect(parseConditions(text)!.attackerLoadouts).toEqual(LOADOUTS);
  });
});
