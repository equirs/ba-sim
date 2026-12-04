import { describe, expect, it } from "vitest";
import type { SpellFilter } from "./spell-filters";
import { SPELLS } from "./spell-list";
import { placeSpells } from "./spellbook-layout";

const hiding =
  (...off: SpellFilter[]) =>
  (filter: SpellFilter) =>
    !off.includes(filter);
const HEALER = { hasRing: true, lowAlchFirst: true };
const OTHER = { hasRing: false, lowAlchFirst: false };
const named = (name: string, off: SpellFilter[], owner = HEALER) =>
  placeSpells(hiding(...off), owner).find(({ spell }) => spell.name === name);

describe("spellbook layout", () => {
  it("shows the whole book in 7 columns of small icons, Low Level Alchemy first and then by level", () => {
    const placed = placeSpells(hiding(), HEALER);
    expect(placed).toHaveLength(SPELLS.length);
    expect(placed[0]?.spell.name).toBe("Low Level Alchemy");
    const rest = SPELLS.filter(({ name }) => name !== "Low Level Alchemy").map(({ level }) => level);
    expect(placed.slice(1).map(({ spell }) => spell.level)).toEqual(rest.sort((a, b) => a - b));
    expect(placed[0]).toMatchObject({ x: 5, y: 0, width: 24 });
    expect(placed[1]!.x - placed[0]!.x).toBe(26);
  });

  it("grows the icons when few spells are left, with resizing on", () => {
    const utility = placeSpells(hiding("combat", "teleport"), HEALER);
    expect(utility).toHaveLength(13);
    expect(utility[0]).toMatchObject({ width: 40 });
    expect(utility[1]!.x - utility[0]!.x).toBe(68);
  });

  it("keeps small icons in 4 columns with resizing off", () => {
    const utility = placeSpells(hiding("combat", "teleport", "resizing"), HEALER);
    expect(utility[0]).toMatchObject({ width: 24 });
    expect(utility[1]!.x - utility[0]!.x).toBe(48);
    expect(utility[4]!.y - utility[0]!.y).toBe(48);
  });

  it("puts Low Level Alchemy over the horn's slot with combat and teleport spells hidden", () => {
    const slot = { x: 16, y: 8, width: 36, height: 32 };
    const low = named("Low Level Alchemy", ["combat", "teleport"])!;
    expect(low).toMatchObject({ x: 7, y: 0, width: 40 });
    expect(low.x < slot.x + slot.width && low.x + low.width > slot.x).toBe(true);
    expect(low.y < slot.y + slot.height && low.y + low.height > slot.y).toBe(true);
  });

  it("keeps the level order without the setting", () => {
    const placed = placeSpells(hiding(), OTHER);
    expect(placed[0]?.spell.name).toBe("Lumbridge Home Teleport");
    expect(placed.map(({ spell }) => spell.level)).toEqual(SPELLS.map(({ level }) => level).sort((a, b) => a - b));
  });

  it("lights alchemy only for a player with the ring", () => {
    expect(named("High Level Alchemy", [])?.lit).toBe(true);
    expect(named("High Level Alchemy", [], OTHER)?.lit).toBe(false);
    expect(named("Wind Strike", [])?.lit).toBe(false);
    expect(named("Lumbridge Home Teleport", [], OTHER)?.lit).toBe(true);
  });

  it("hides alchemy with the runes filter, which ignores the ring as in the client", () => {
    expect(named("High Level Alchemy", ["runes"])).toBeUndefined();
    expect(named("Lumbridge Home Teleport", ["runes"])).toBeDefined();
  });

  it("shows nothing when every group is filtered out", () => {
    expect(placeSpells(hiding("combat", "teleport", "utility"), HEALER)).toEqual([]);
  });

  it("hides nothing for the level and requirements filters", () => {
    expect(placeSpells(hiding("level", "requirements"), HEALER)).toHaveLength(SPELLS.length);
  });
});
