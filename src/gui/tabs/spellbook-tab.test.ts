import { describe, expect, it } from "vitest";
import { SpellFilters, type SpellFilter } from "./spell-filters";
import { SpellbookTab } from "./spellbook-tab";
import { placeSpells, type BookOwner } from "./spellbook-layout";

const font = { width: (text: string) => text.length * 5 };
const content = { x: 100, y: 200 };
const inTab = (x: number, y: number) => ({ x: content.x + x, y: content.y + y });
const BUTTON = inTab(95, 250);

function tab() {
  const healer = new SpellFilters(null, "healer", ["combat"]);
  const others = new SpellFilters(null, "others");
  return { healer, others, book: new SpellbookTab({ healer, others }, font) };
}

const HEALER = { hasRing: true, lowAlchFirst: true };
const OTHER = { hasRing: false, lowAlchFirst: false };

// where the spell draws with the filters of tab()
function spellPoint(name: string, owner: BookOwner) {
  const isOn = owner.hasRing ? (filter: SpellFilter) => filter !== "combat" : () => true;
  const placed = placeSpells(isOn, owner).find(({ spell }) => spell.name === name)!;
  return inTab(placed.x + 5, placed.y + 5);
}

describe("spellbook tab", () => {
  it("selects alchemy for a player with the ring", () => {
    const [option] = tab().book.optionsAt(content, spellPoint("High Level Alchemy", HEALER), HEALER);
    expect(option).toMatchObject({ action: "Cast", target: { name: "High Level Alchemy" }, selectSpell: "high" });
    const [low] = tab().book.optionsAt(content, spellPoint("Low Level Alchemy", HEALER), HEALER);
    expect(low?.selectSpell).toBe("low");
  });

  it("selects spells cast at NPCs without runes, but not other spells, or alchemy without the ring", () => {
    const [strike] = tab().book.optionsAt(content, spellPoint("Wind Strike", OTHER), OTHER);
    expect(strike?.selectSpell).toBe("Wind Strike");
    const [teleport] = tab().book.optionsAt(content, spellPoint("Varrock Teleport", OTHER), OTHER);
    expect(teleport?.action).toBe("Cast");
    expect(teleport).not.toHaveProperty("selectSpell");
    const [alch] = tab().book.optionsAt(content, spellPoint("High Level Alchemy", OTHER), OTHER);
    expect(alch).not.toHaveProperty("selectSpell");
  });

  it("swaps the spells for the filter rows from the button, which change that seat's filters", () => {
    const { book, healer, others } = tab();
    const [button] = book.optionsAt(content, BUTTON, HEALER);
    expect(button?.action).toBe("Filters");
    button?.act?.();
    const [row] = book.optionsAt(content, inTab(95, 50), HEALER);
    expect(row?.action).toBe("Change");
    row?.act?.();
    expect(healer.isOn("combat")).toBe(true);
    expect(others.isOn("combat")).toBe(true);
    book.optionsAt(content, inTab(95, 50), OTHER)[0]?.act?.();
    expect(others.isOn("combat")).toBe(false);
    book.optionsAt(content, BUTTON, HEALER)[0]?.act?.();
    expect(book.optionsAt(content, inTab(95, 50), HEALER)[0]?.action).not.toBe("Change");
  });

  it("offers nothing on empty space", () => {
    expect(tab().book.optionsAt(content, inTab(1, 1), HEALER)).toEqual([]);
  });
});
